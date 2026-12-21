import {admin,json,err,authenticate,londonDay,londonWeekday} from '../_shared/common.ts';

// Discovery is a register-only research list. Never assign a caller, add a
// contact or release a January prospect on the strength of a SIC match.
const BUILDING = ['41202','43390'];
const OTHER = ['43910','43991','37000','43342','80200','81210','81221','81222','81229'];
const SOURCE = 'companies_house_trades';
const PAGE = 15;
const MAX_PROFILES = 75;

async function ch(path: string, key: string) {
  const response = await fetch('https://api.company-information.service.gov.uk' + path, {
    headers: {authorization: 'Basic ' + btoa(key + ':'), accept: 'application/json'},
    signal: AbortSignal.timeout(9000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Companies House returned HTTP ' + response.status);
  return response.json();
}

async function configuredTarget() {
  const {data, error} = await admin.from('aurel_settings').select('value').eq('key','discovery').single();
  if (error) throw error;
  const config = data?.value;
  if (config?.enabled !== true || config.sector !== 'trades') return 0;
  const n = Number(config.target_per_workday ?? 15);
  return Number.isInteger(n) && n > 0 ? Math.min(15,n) : 0;
}

type Candidate = {company_number: string, company_status: string, company_type: string};
type Row = {
  company_number: string, company_type: string, legal_name: string, sector: string,
  status: string, location: string, source: string, source_url: string, notes: string
};
function natural(value: unknown) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

async function research(key: string, target: number, today: string, deadline: number) {
  // Rotate secondary trades and resume each SIC where its previous run ended.
  const prior = await admin.from('aurel_discovery_runs').select('details')
    .eq('source',SOURCE).eq('status','completed').order('run_date',{ascending:false}).limit(1).maybeSingle();
  if (prior.error) throw prior.error;
  const previous = prior.data?.details;
  const round = natural(previous?.round);
  const codes = ['43210','43220',BUILDING[round % BUILDING.length],
    OTHER[2*round % OTHER.length],OTHER[(2*round+1) % OTHER.length]];
  const offsets: Record<string,number> = {};
  for (const code of ['43210','43220',...BUILDING,...OTHER]) {
    offsets[code] = natural(previous?.offsets?.[code]);
  }
  const found: Row[] = [];
  const seen = new Set<string>();
  const exhausted = new Set<string>();
  let examined = 0;
  let scanned = 0;
  const enough = () => found.length >= target || examined >= MAX_PROFILES || Date.now() >= deadline;

  // At most two pages per code in one invocation. Existing company numbers
  // are removed in bulk. Interleave the codes to avoid filling a run with one trade.
  for (let pageIndex = 0; pageIndex < 2 && !enough(); pageIndex++) {
    const pages = new Map<string,Candidate[]>();
    for (const code of codes) {
      if (exhausted.has(code) || enough()) continue;
      const params = new URLSearchParams({company_status:'active',company_type:'ltd',
        sic_codes:code,size:String(PAGE),start_index:String(offsets[code])});
      const page = await ch('/advanced-search/companies?' + params,key);
      if (page !== null && !Array.isArray(page.items)) throw new Error('Invalid register results');
      const items: Candidate[] = page?.items ?? [];
      if (!items.length) {
        offsets[code] = 0;
        exhausted.add(code);
      } else {
        pages.set(code,items);
      }
    }
    if (!pages.size || enough()) break;
    const numbers = [...pages.values()].flat().map(x => x.company_number)
      .filter(n => typeof n === 'string' && /^[A-Z0-9]{8}$/.test(n));
    const matches = numbers.length ? await admin.from('aurel_companies')
      .select('company_number').in('company_number',numbers) : {data:[],error:null};
    if (matches.error) throw matches.error;
    for (const row of matches.data ?? []) seen.add(row.company_number);

    for (let i = 0; i < PAGE && !enough(); i++) {
      for (const [code,items] of pages) {
        if (enough()) break;
        const item = items[i];
        if (!item) continue;
        scanned++;
        offsets[code]++;
        if (i + 1 === items.length && items.length < PAGE) {
          offsets[code] = 0;
          exhausted.add(code);
        }
        const n = item.company_number;
        if (typeof n !== 'string' || !/^[A-Z0-9]{8}$/.test(n) || seen.has(n)
          || item.company_status !== 'active' || item.company_type !== 'ltd') continue;
        seen.add(n);
        examined++;
        const d = await ch('/company/' + n,key);
        if (!d || d.company_number !== n || typeof d.company_name !== 'string' || !d.company_name.trim()
          || d.type !== 'ltd' || d.company_status !== 'active' || d.company_status_detail
          || d.date_of_cessation || d.registered_office_is_in_dispute || d.has_been_liquidated
          || d.accounts?.next_accounts?.overdue || d.accounts?.overdue || d.confirmation_statement?.overdue
          || d.accounts?.next_accounts?.due_on < today || d.confirmation_statement?.next_due < today
          || !Array.isArray(d.sic_codes) || !d.sic_codes.includes(code)) continue;
        const area = String(d.registered_office_address?.postal_code ?? '').toUpperCase().match(/^[A-Z]{1,2}(?=\d)/)?.[0];
        found.push({
          legal_name:d.company_name.trim(), company_number:n, company_type:'limited', sector:'trades',
          location:area ? 'Registered postcode area ' + area : '', source:'Companies House',
          source_url:'https://find-and-update.company-information.service.gov.uk/company/' + n,
          status:'discovered',
          notes:'Active limited company, SIC ' + code + ', checked ' + today +
            '. Verify trading activity, team size, website and contact permissions before any approach.',
        });
      }
    }
  }
  return {found, details:{codes, round:round+1, offsets, examined, scanned, timeLimited:Date.now() >= deadline}};
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return json({ok:true});
  if (req.method !== 'POST') return json({error:'POST required'},405);
  const who = await authenticate(req,'admin',true);
  if (!who.ok) return json({error:who.reason},401);
  if (['Sat','Sun'].includes(londonWeekday())) return json({ok:true,skipped:'Weekdays only'});

  const today = londonDay();
  const deadline = Date.now() + 85000;
  let runId: string | undefined;
  let added = 0;
  let writeAttempted = false;
  try {
    // Identical guard for a director clicking the button and a scheduled job.
    const target = await configuredTarget();
    if (!target) return json({ok:true,skipped:'Trade discovery is disabled or unconfigured'});
    const key = Deno.env.get('COMPANIES_HOUSE_API_KEY');
    if (!key) throw new Error('Companies House API key is not configured');
    const existing = await admin.from('aurel_discovery_runs').select('*').eq('run_date',today).maybeSingle();
    if (existing.error) throw existing.error;
    const old = existing.data;
    // Never repeat a write after an ambiguous response. Standard uniqueness
    // and the failed-to-running transition serialize competing invocations.
    if (old && (old.source !== SOURCE || old.status !== 'failed' || old.added || old.details?.writeAttempted !== false)) {
      return json({ok:true,skipped:'Discovery already claimed today',added:old.added});
    }
    const entry = {source:SOURCE,target,status:'running',added:0,details:{},started_at:new Date().toISOString(),finished_at:null};
    const attempt = old
      ? await admin.from('aurel_discovery_runs').update(entry).eq('id',old.id).eq('status','failed')
        .eq('details->>writeAttempted','false').select('id').maybeSingle()
      : await admin.from('aurel_discovery_runs').insert({...entry,run_date:today}).select('id').single();
    if (attempt.error && attempt.error.code !== '23505') throw attempt.error;
    if (!attempt.data) return json({ok:true,skipped:'Another discovery run claimed today'});
    const id = attempt.data.id;
    runId = id;
    const {found,details} = await research(key,target,today,deadline);
    if (await configuredTarget() !== target) throw new Error('Discovery settings changed. No firms imported.');
    if (found.length) {
      writeAttempted = true;
      const saved = await admin.from('aurel_companies').upsert(found,{
        onConflict:'company_number',ignoreDuplicates:true,
      }).select('id');
      if (saved.error) throw saved.error;
      if (!Array.isArray(saved.data)) throw new Error('Unconfirmed register import. Review before retrying.');
      added = saved.data.length;
    }
    const finished = await admin.from('aurel_discovery_runs').update({
      status:'completed',added,details,finished_at:new Date().toISOString(),
    }).eq('id',id).select('id').single();
    if (finished.error) throw finished.error;
    return json({ok:true,target,added,examined:details.examined,shortfall:target-added,
      note:'UK trade register research only. No contacts added or calls cleared.'});
  } catch (e) {
    const error = e instanceof Error ? err(e) : 'Database operation failed. Review discovery status.';
    if (runId) {
      const failed = await admin.from('aurel_discovery_runs').update({
        status:'failed',added,details:{error,writeAttempted},finished_at:new Date().toISOString(),
      }).eq('id',runId).eq('status','running');
      if (failed.error) return json({ok:false,added,error:'Could not confirm run status. Check the database before retrying.'},503);
    }
    return json({ok:false,added,error},503);
  }
});
