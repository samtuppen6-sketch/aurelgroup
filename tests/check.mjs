import fs from 'node:fs';import assert from 'node:assert/strict';import path from 'node:path';import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const sql=read('supabase/migrations/20261008141223_aurel_sales_pro_initial.sql');
const mail=read('supabase/functions/aurel-mailer/index.ts');
const reply=read('supabase/functions/aurel-replies/index.ts');
const discovery=read('supabase/functions/aurel-discover/index.ts');
const client=read('public/app.js');
let count=0;const check=(desc,test)=>{assert.ok(test,desc);console.log('PASS '+desc);count++};
for(const table of ['members','companies','contacts','research','suppressions','outreach','inbound','tasks','opportunities','activities','discovery_runs','settings']){
 check(`RLS is enabled on aurel_${table}`,sql.includes(`alter table public.aurel_${table} enable row level security`));
}
check('separate Aurel scope',!sql.includes('prospect_records')&&!sql.includes('pallet_prospect_campaigns'));
check('member and edit role checks exist',sql.includes('aurel_is_member()')&&sql.includes('aurel_can_edit()'));
check('RLS viewer cannot mutate CRM data',sql.includes('create policy edit_companies on public.aurel_companies for all to authenticated using (public.aurel_can_edit())'));
check('outbound off by default',sql.includes('"enabled":false,"daily_send_limit":15'));
check('approval constraints enforced',sql.includes('aurel_approval_required')&&sql.includes('aurel_protect_outreach'));
check('outbound requires human approval',mail.includes("o.status!=='approved'")&&mail.includes('o.approved_at'));
check('outbound hard-checks Aurel Gmail mailbox',mail.includes("emailOf(profile.emailAddress??'')!==sender")&&mail.includes("const sender='sam@aurelgroup.ai'"));
check('outbound atomic daily cap',mail.includes("admin.rpc('aurel_claim_send'")&&sql.includes('pg_advisory_xact_lock'));
check('opt-outs are suppressed',reply.includes('aurel_suppressions')&&reply.includes('do_not_contact:true'));
check('inbound replies trigger tasks',sql.includes('create trigger aurel_inbound_task')&&sql.includes("'Respond to inbound email'"));
check('discovery obeys weekday and 15 cap',discovery.includes("['Sat','Sun']")&&discovery.includes('Math.min(15,'));
check('Trade discovery checks identity and status',discovery.includes('d.company_number !== n')&&discovery.includes('api.company-information.service.gov.uk')&&!discovery.includes('55100'));
check('front-end does not hold service-role secrets',!client.includes('SERVICE_ROLE_KEY')&&!client.includes('GMAIL_REFRESH_TOKEN'));
check('frontend contains complete CRM modules', ['dashboard','companies','outreach','tasks','pipeline','calls','research','settings'].every(x=>client.includes(`['${x}'`)));

// Exercise the actual Edge Function with no network, secrets or Supabase project.
// Node 22.13+ provides the TypeScript eraser used by these tests.
import {stripTypeScriptTypes} from 'node:module';
import {runInNewContext} from 'node:vm';
const edgeJS = stripTypeScriptTypes(discovery.replace(/^import .*?;\s*/,''));
const enabled = {enabled:true,sector:'trades',target_per_workday:30};
async function exercise({job=false,setting=enabled,during=setting,weekday='Mon',existing=null,deny=false,rateLimit=false}={}) {
  let handle,settingsReads=0,last,inserted=[];
  const requests=[],changed=[];
  const admin={from(table){
    assert(['aurel_settings','aurel_discovery_runs','aurel_companies'].includes(table));
    let record,operation='read',columns,parameters;
    const builder={
      select(names){columns=names;return this},eq(){return this},order(){return this},limit(){return this},
      in(k,values){assert.equal(k,'company_number');parameters=values;return this},
      insert(value){operation='insert';record=value;return this},
      update(value){operation='update';record=value;return this},
      upsert(rows,options){assert.equal(options.onConflict,'company_number');assert.equal(options.ignoreDuplicates,true);operation='upsert';record=rows;return this},
      maybeSingle(){return this},single(){return this},
      then(resolve,reject){
        try {
          if(operation!=='read')changed.push(table);
          if(table==='aurel_settings')return resolve({data:{value:settingsReads++ ? during : setting}});
          if(table==='aurel_discovery_runs'){
            if(record){last=record;return resolve({data:{id:'run'}})}
            const details={round:0,offsets:{43210:75}};
            return resolve({data:columns==='details'?{details}:existing});
          }
          if(operation==='upsert'){
            inserted=record;return resolve({data:inserted.map((_,i)=>({id:i}))});
          }
          // The first page has already been researched.
          return resolve({data:parameters.filter(n=>n.endsWith('0')).map(company_number=>({company_number}))});
        }catch(error){reject(error)}
      },
    };
    return builder;
  }};
  async function fetch(input){
    const url = new URL(input);requests.push(url);
    assert.equal(url.origin,'https://api.company-information.service.gov.uk');
    if(rateLimit)return {ok:false,status:429};
    if(url.pathname==='/advanced-search/companies'){
      const params=url.searchParams;
      assert.equal(params.get('company_status'),'active');assert.equal(params.get('company_type'),'ltd');
      const code=params.get('sic_codes');
      const offset=Number(params.get('start_index'));
      const page=offset>=(code==='43210'?90:15)?1:0;
      const items=Array.from({length:15},(_,i)=>({
        company_number:code+String(i).padStart(2,'0')+page,company_type:'ltd',company_status:'active',
      }));
      return {ok:true,json:async()=>({items})};
    }
    const company_number=url.pathname.split('/').pop();
    const code=company_number.slice(0,5);
    const badProfiles=[
      {type:'llp'}, {company_status:'dissolved'}, {company_number:'99999999'},
      {company_status_detail:'active-proposal-to-strike-off'}, {sic_codes:['55100']},
      {accounts:{next_accounts:{overdue:true}}}, {confirmation_statement:{next_due:'2025-01-01'}},
      {registered_office_is_in_dispute:true}, {company_name:''},
    ];
    return {ok:true,json:async()=>({
      type:'ltd',company_status:'active',company_name:'Example Ltd',company_number,
      sic_codes:[code],registered_office_address:{postal_code:'AB1 2CD'},
      ...badProfiles[Number(company_number.slice(5,7))],
    })};
  }
  runInNewContext(edgeJS,{
    admin,fetch,URLSearchParams,AbortSignal,btoa,
    Deno:{env:{get:()=> 'offline-test'},serve(fn){handle=fn}},
    authenticate:async()=>({ok:!deny,job,reason:'Denied'}),
    json:(body,status=200)=>({body,status}),err:e=>e.message,
    londonWeekday:()=>weekday,londonDay:()=>'2027-01-04',
  });
  const response=await handle({method:'POST'});
  return {...response,requests,changed,last,inserted};
}
for(const [why,options] of [
  ['manual switch off',{setting:{...enabled,enabled:false}}],
  ['job switch off',{job:true,setting:{...enabled,enabled:false}}],
  ['wrong sector',{setting:{...enabled,sector:'hospitality'}}],
  ['zero target',{setting:{...enabled,target_per_workday:0}}],
  ['weekend',{weekday:'Sat'}],
  ['duplicate day',{existing:{status:'completed'}}],
  ['uncertain previous write',{existing:{source:'companies_house_trades',status:'failed',added:0,details:{writeAttempted:true}}}],
  ['missing authorisation',{deny:true}],
]){
  const r=await exercise(options);
  check(why+' prevents discovery',!r.requests.length&&!r.changed.length&&(options.deny?r.status===401:r.body.skipped));
}
const run=await exercise();
check('trade search resumes the last cursor and pages beyond existing firms',
  run.requests[0].searchParams.get('start_index')==='75'&&run.requests[5].searchParams.get('start_index')==='90');
check('15 unique companies maximum with a spread of trades',
  run.body.added===15&&new Set(run.inserted.map(x=>x.company_number)).size===15&&
  new Set(run.inserted.map(x=>x.company_number.slice(0,5))).size===5);
check('invalid profiles rejected, no contacts, guesses, addresses or queue release',
  run.inserted.every(x=>Number(x.company_number.slice(5,7))>=9&&x.company_number.endsWith('1')&&
    x.sector==='trades'&&x.status==='discovered'&&x.location==='Registered postcode area AB'&&
    !('employees' in x||'turnover_gbp' in x||'phone' in x||'email' in x)));
check('completed run records the next cursor',run.last?.status==='completed'&&run.last?.details.offsets['43210']===102);
const stopped=await exercise({during:{...enabled,enabled:false}});
check('switch off before insert prevents any new company',!stopped.inserted.length&&stopped.last?.status==='failed');
const throttled=await exercise({rateLimit:true});
check('register throttling aborts immediately',throttled.requests.length===1&&!throttled.inserted.length&&throttled.status===503);
console.log(`RESULT: ${count}/${count} checks passed.`);
