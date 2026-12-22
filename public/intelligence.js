// Director-only research. All totals and filtering run on the full server-side cohort.
const names={headcount:'Headcount',turnover:'Turnover',admin_function:'Admin function',multi_site:'Multiple sites',field_teams:'Field teams',operations_workflow:'Operations',expansion:'Expansion',signed_award:'Signed work',named_supplier:'Named supplier',framework_place:'Framework place',submitted_bid:'Submitted bid',shortlisted:'Shortlisted',vacancy:'Job adverts'};
const research={priority49:'Priority 49',tradefit:'New trade matches',missing277:'Missing 277',top50:'Top 50 for review',sample20:'Audit sample',bigfirms:'Larger firms and groups',award_review:'Manual checks',notice_ids:'Unmatched suppliers',rolling:'New suppliers'};
const choices={...research,fit:'Commercial fit',paired:'Fit with both contacts',all:'All January firms',inventory:'Post-pilot pairs',open:'Original gaps remaining',resolved:'Original gaps filled',pending:'Awaiting screening',ready:'Cleared for calls',pilot:'Pilot',new:'Newly qualified',signals:'New reasons',phone:'Missing phone',email:'Missing email',officers:'Directors found',growth:'Comparable accounts',...names};
const readiness={
 fit_phone:'Qualified with phone',screened:'Current screening pass',campaign_ready:'Email campaign ready',
 research_hold:'Qualified on research hold',promoted:'Added to screening',original317:'Initial review batch',
 email_published:'Published email',email_verified:'Verified inbox',email_unverified:'Unverified email',email_invalid:'Invalid email',mx_ok:'Mail routing confirmed'
};
const num=x=>Number(x||0).toLocaleString('en-GB');
const percent=(v,total)=>total?Math.round((v||0)*100/total):0;
const stamp=t=>t?new Date(t).toLocaleString('en-GB',{timeZone:'Europe/London',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'Awaiting first run';
export function intelligence({db,esc,money,safeUrl}){
 let report=null, segment='fit', query='', offset=0, version=0, timer, failure=false;
 const clear=()=>{version++;clearTimeout(timer);report=null;segment='fit';query='';offset=0;failure=false};
 const filter=(key,label,cl='')=>`<button type="button" class="${cl}" data-segment="${esc(key)}">${label}</button>`;
 const mark=(ok,text)=>`<span class="imark ${ok?'yes':''}">${ok?'✓':'–'} ${text}</span>`;
 const meter=(n,total)=>`<div class="imeter"><i style="width:${Math.min(100,percent(n,total))}%"></i></div>`;
 const card=(s,t,n,d)=>filter(s,`<span>${t}</span><strong>${num(n)}</strong><small>${d}</small>`,'icard');
 const source=(url,title)=>{const u=safeUrl(url);return u==='#'?'':`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(title)} ↗</a>`};
 const signal=k=>Object.hasOwn(names,k)?names[k]:k;
 function checks(r){
  const links=[source(r.phone_url,'Phone source'),source(r.email_url,'Email source')].filter(Boolean);
  const searches=(Array.isArray(r.search_links)?r.search_links:[])
    .filter(x=>typeof x?.label==='string'&&x.label.trim()&&typeof x.url==='string')
    .map(x=>source(x.url,x.label)).filter(Boolean);
  const show=(label,value)=>value?`<p><b>${label}</b> ${esc(value)}</p>`:'';
  const fields=[
   show('Research review',r.review_note),
   show('Inbox status',r.email_check),
   show('Suggested contact',r.route_role),
   show('Latest lookup',r.last_lookup),
   links.length?`<div class="isources">${links.join(' ')}</div>`:''
  ].join('');
  if(!fields&&!searches.length)return '';
  return `<div class="ichecks">${fields?`<div>${fields}</div>`:''}
   ${searches.length?`<div class="isearch"><b>Check other sources</b>
   <small>Confirm the business name and location before relying on a match.</small>
   <div class="isources">${searches.join(' ')}</div></div>`:''}</div>`;
 }
 function awardRow(r){
  const reg=r.company_number;
  const route=({standalone:'Individual award',call_off:'Framework call-off',framework_place:'Framework place',shared:'Shared award',unresolved:'Route unconfirmed',award_only:'Signature unconfirmed',excluded:'Excluded',superseded:'Superseded'})[r.kind]||'Route unconfirmed';
  const rows=(r.ads||[]).map(j=>`<p>${source(j.url,j.title)} · ${esc([j.type,j.method?'Match '+j.method:'Check employer',j.posted||'Date unknown',j.live===true?'Listed at last check':'Check availability'].join(' · '))}<br>${esc(j.basis)}</p>`).join('');
  const links=[[r.notice_url,'Notice'],[r.ref_url,'Cross-check'],[reg?'https://find-and-update.company-information.service.gov.uk/company/'+reg:null,'Companies House'],[r.filing_url,'Accounts'],[r.careers_url,'Employer'],[r.sites_url,'Offices'],[r.group_url,'Group'],[r.trade_source,'Trade evidence']].filter(([url])=>url).map(([url,label])=>source(url,label)).join(' ');
  const who=[r.trade,r.town,reg].filter(Boolean).join(' · ');
  const notes=[
   r.supplier&&r.supplier!==r.legal_name?'Supplier in notice · '+r.supplier:'',
   [r.company_status,r.company_type,r.live_sic?.join(', '),r.registry_checked?'Registry check '+stamp(r.registry_checked):''].filter(Boolean).join(' · '),
   r.group_review,r.issue,
   r.period_end?['Accounts to '+r.period_end,r.filing_result,r.filing_checked?'Checked '+stamp(r.filing_checked):''].filter(Boolean).join(' · '):r.filing_result,
   r.title, r.buyer?'Buyer · '+r.buyer:'',
   reg?[r.verified_work===true&&r.uk_signed?'Signed '+r.uk_signed:r.reported_date?'Reported date '+r.reported_date+' (check pending)':'Signature unknown',route,r.contract_end?'Published end '+r.contract_end:''].filter(Boolean).join(' · '):'',
   r.notice_amount!=null?'Published value · '+(r.currency==='GBP'?money(r.notice_amount):num(r.notice_amount)+' '+(r.currency||'currency unknown'))+'. May cover multiple suppliers or years. Supplier revenue unknown.':'',
   r.scope_detail,r.evidence_note,r.note,r.audit?'Supplier audit · '+r.audit:'',
   r.source_checked?'Source checked '+stamp(r.source_checked):'',
   r.careers_result?[r.careers_result,r.careers_checked].filter(Boolean).join(' · '):'',
   r.site_points?'Multiple operating sites confirmed':''
  ].filter(Boolean);
  const rank=['top50','tradefit'].includes(segment)?r.position_in_list:segment===r.cohort?r.research_rank:null;
  return `<details class="ifirm" data-company="${esc(reg||r.notice_url)}"><summary>
   <div><b>${rank?'#'+num(rank)+' · ':''}${esc(r.legal_name)}</b><small>${esc(who)}</small></div>
   <div class="ibadges">${r.score!=null?'<span>'+num(r.score)+' pts</span>':''}${r.office_listed?'<span>Office role</span>':''}${r.field_live?'<span>Field role</span>':''}${r.win_points?'<span>Signed work</span>':''}</div>
   <div>${r.staff!=null?num(r.staff)+' staff':'Staff unknown'}<small>${esc(r.lane)}</small></div><span class="igate">Research hold</span></summary>
   <div class="ifacts">${notes.map(n=>'<p>'+esc(n)+'</p>').join('')}${rows}<div class="isources">${links}</div></div></details>`;
 }
 function company(r){
 if(r.research_mode)return awardRow(r);
 const badges=r.reasons.map(k=>`<span>${esc(signal(k))}</span>`).join('')||'<small>Evidence pending</small>';
 const links=[...new Map(r.evidence.map(e=>[e.source,source(e.source,signal(e.kind)+(e.priority?'':' · historical'))])).values()];
 const notes=[r.identity_note,r.email_review,r.phone_review,r.mail_note,r.phone_note,r.check_headcount?'Conflicting staff figures. Recheck the filing.':'',r.staff||r.why_now,r.award?'Notice · '+r.award:'',...(r.context||[]).map(x=>x.claim),r.finding,r.last_at?'Website check · '+stamp(r.last_at)+' · '+String(r.outcome).replaceAll('_',' '):''].filter(Boolean);
 const dir=(r.people||[]).map(p=>[p.name,p.role].filter(Boolean).join(' · ')).join(' / ');
 const change=Object.entries(r.growth||{}).filter(([k,v])=>k.endsWith('_growth_pct')&&v!=null).map(([k,v])=>`${k.startsWith('turnover')?'Turnover':'Headcount'} ${Number(v)>0?'+':''}${Number(v).toFixed(1)}%`);
 return `<details class="ifirm" data-company="${esc(r.company_number)}"><summary><div><b>${esc(r.legal_name)}</b><small>${esc([r.trade,r.location].filter(Boolean).join(' · '))}</small></div><div class="ibadges">${badges}</div><div>${mark(r.has_phone,'Phone')} ${mark(r.has_email,'Email')}${r.campaign_ready===true?'<small class="ipass">Campaign ready</small>':''}</div><span class="igate${r.gate==='Clear'?' ipass':''}">${esc(r.gate||'Research hold')}</span></summary>
 <div class="ifacts"><p>${esc(['No. '+r.company_number,r.period?'Accounts to '+r.period:null,r.employees!=null?num(r.employees)+' staff':null,r.turnover!=null?money(r.turnover)+' turnover':null,...change,r.pool,r.owner_name].filter(Boolean).join(' · '))}</p>
 ${checks(r)}
 ${notes.map(x=>`<p>${esc(x)}</p>`).join('')}
 ${dir?`<p><b>Registered officers</b> ${esc(dir)} ${source(r.officer_source,'Register')}</p>`:''}
 <div class="isources">${links.join(' ')}</div></div></details>`;
 }
 function workers(d){
 return d.workers.map(w=>{
 const current=w.status==='running'||w.status==='starting', feed=w.jobname.endsWith('awards')?d.feeds?.find(f=>f.feed!=='vacancies'&&f.status==='retry'):w.jobname.endsWith('vacancies')?d.feeds?.find(f=>f.feed==='vacancies'):w.jobname.endsWith('financial')?d.financial:w.jobname.endsWith('sites')?d.domains:null;
 const issue=['failed','retry','partial','error','rate_limited','backoff'].includes(feed?.status)||w.last_status==='failed'||(w.jobname.endsWith('contacts')&&d.web?.errors>0);
 const label=!w.active?'Paused':current?'Running':issue?'Check run':w.finished?'Scheduled':'Waiting';
 return `<div class="iworker"><span><b>${esc(w.label)}</b><small>${esc(stamp(w.finished))}</small></span><span class="istatus ${issue||!w.active?'warn':''}">${label}</span></div>`;
 }).join('');
 }

 // Research, call clearance and mail eligibility are separate server-side checks.
 function stages(d){
  const t=d.totals;
  const stage=(key,label,count,detail)=>filter(key,`<span>${label}</span><strong>${num(count)}</strong><small>${detail}</small>`,'istage');
  const item=(key,label,n,cls='')=>filter(key,`<span>${label}</span><b>${num(n)} <i aria-hidden="true">→</i></b>`,'iitem '+cls);
  const sent=d.sending===true;
  const sample=t.original317_total?`${num(t.original317)} of ${num(t.original317_total)} reviewed`:`${num(t.original317)} reviewed`;
  return `<section class="istages" aria-label="Prospect readiness">
   ${stage('fit','Research reason found',t.fit,`${num(t.single_reason)} with one signal`)}
   ${stage('fit_phone','Phone on file',t.fit_phone,`${percent(t.fit_phone,t.fit)}% of qualified firms`)}
   ${stage('screened','Screening passed',t.screened,'Current TPS and CTPS checks')}
   ${stage('ready','Cleared to call',t.ready,`${num(t.pilot_ready)} of ${num(t.pilot)} pilot firms`)}
  </section>
  <div class="iroutes">
   <section>
    <div class="igroup"><h3>Call preparation</h3>${filter('all',num(t.firms)+' firms in scope →','ilink')}</div>
    <p class="inote">A phone number can be on file while identity checks, screening or the launch date still hold a call.</p>
    ${item('research_hold','Qualified on research hold',t.research_hold)}
    ${item('phone','Qualified without a phone',t.need_phone)}
    ${item('promoted','Added to the screening queue',t.promoted)}
    ${item('pending','Awaiting screening · pilot and January',t.pending)}
    <div class="itrace">${filter('original317','Initial batch · '+sample+' →','ilink')}<small>${num(t.launch_hold)} waiting on launch · ${num(t.blocked)} blocked in the call queue</small></div>
   </section>
   <section>
    <div class="igroup"><h3>Email preparation</h3><span class="istatus${sent?'':' warn'}">${sent?'Sending enabled':'Sending paused'}</span></div>
    <p class="inote">A published address and a working mail domain still need an inbox check. Each count covers qualified firms.</p>
    <div class="imail">
     ${item('email_published','Published',t.email_published)}
     ${item('mx_ok','Mail routing',t.mx_ok)}
     ${item('email_unverified','Unverified',t.email_unverified)}
     ${item('email_verified','Verified',t.email_verified)}
     ${item('email_invalid','Invalid',t.email_invalid)}
     ${item('email','Missing',t.need_email)}
    </div>
    ${item('campaign_ready','Email campaign ready',t.campaign_ready,'iqualified')}
    <small>Approved January email contacts with a connected owner. Call screening and sending are separate.</small>
   </section>
  </div>`;
 }
 function render(){
 if(!report)return `<div class="panel">${failure?'Could not load the director dashboard.':'Loading enrichment…'} ${failure?'<button class="btn" type="button" data-intel-refresh>Retry</button>':''}</div>`;
 const d=report,t=d.totals,u=d.pipeline,open=t.original-t.resolved, pair=t.inventory, short=Math.max(0,600-pair),mix=d.mix||{},top=Math.max(1,...Object.values(mix));
 const extended=Object.keys(readiness).every(key=>Number.isFinite(t[key]));
 const options=extended?{...choices,...readiness}:choices;
 const kpi=(n,title)=>`<div><b>${num(n)}</b><span>${title}</span></div>`;
 const track=(s,n,total,label)=>filter(s,`<div><b>${label}</b><span>${num(n)} <small>· ${percent(n,total)}%</small></span></div>${meter(n,total)}`,'itrack');
 return `<div class="intel"><div class="ihead"><div><h2>January intelligence</h2><span>UK trades · ${esc(stamp(d.asof))} London · Updates every 5 min</span></div><button class="btn" type="button" data-intel-refresh>↻ Refresh</button></div>
 ${failure?'<div class="iwarn" role="alert">Showing the last successful update. Refresh to retry.</div>':''}
 ${extended?stages(d):`<div class="icards">${card('all','January firms',t.firms,num(u.staged)+' in the wider research pool')}${card('fit','Commercial fit',t.fit,num(t.single_reason)+' with one reason')}${card('pending','Awaiting screening',t.pending,'In the call queue')}${card('ready','Cleared for calls',t.ready,num(t.pilot_ready)+' of '+num(t.pilot)+' pilot firms')}</div>`}
 <div class="iband"><b>Last 24 hours</b>${kpi(u.discovered,'Discovered')}${kpi(u.checked,'Filings checked')}${kpi(t.new_fit,'Newly qualified')}${kpi(t.new_signals,'New reasons')}</div>
 <div class="igrid"><section><h3>Contact gaps</h3>
 ${track('phone',t.need_phone,t.fit,'Missing phone')}${track('email',t.need_email,t.fit,'Missing email')}${track('paired',t.fit_paired,t.fit,'Both contacts found')}
 <p class="inote">Shares of qualified firms. Across all ${num(t.firms)} firms, ${num(t.phone)} have a phone and ${num(t.email)} have an email. ${num(t.unassigned)} phones are outside the call queue.</p>
 <h3>Original contact gaps</h3>${track('resolved',t.resolved,t.original,'Both details found')}<p>${num(t.reviewed)} of ${num(t.original)} reviewed. ${num(t.gap_email)} need an email, ${num(t.gap_phone)} a phone and ${num(t.gap_both)} both.</p>${filter('open','Review '+num(open)+' remaining →','ilink')}</section>
 <section><h3>Reasons to call</h3><p class="inote">One reason qualifies a business. Firms can appear in several rows.</p>
 ${Object.entries(names).sort((a,b)=>(mix[b[0]]||0)-(mix[a[0]]||0)).map(([k,l])=>filter(k,`<span>${l}</span>${meter(mix[k]||0,top)}<b>${num(mix[k])}</b>`,'ibar')).join('')}
 <div class="ifoot">${filter('officers',num(t.officers)+' with directors','ilink')}${filter('growth',num(t.growth)+' with growth data','ilink')}</div></section>
 <section><h3>Enrichment jobs</h3>${workers(d)}<p class="inote">Last completed run in UK time. ${num(u.assessed)} filings checked overall, ${num(u.extracted)} with figures extracted.</p>
 <div class="ihold">${num(u.staged)} in the wider research pool</div></section></div>
 <section class="ihero"><div><div class="ikicker">RESEARCH COVERAGE · INCLUDES HOLDS</div><div class="ibig">${num(pair)} <span>/ 600</span></div><p>Research records with phone and email</p>${meter(pair,600)}
 <div class="ifoot"><span>${short?num(short)+' more for the planning target':'Planning target reached'}</span>${filter('inventory','Review firms →')}</div></div>
 <div class="iplan"><b>${(pair/600).toFixed(2)} months</b><p>Illustration at 600 first emails a month. Follow-ups also use the daily allowance.</p><small>Planning only. Check Today for approved messages and cleared calls.</small></div></section>
 <div class="iband"><b>Contract research</b>${Object.entries(research).map(([k,label])=>filter(k,label,'ilink')).join(' ')}</div>
 ${Object.hasOwn(research,segment)?'<p><b>'+esc(research[segment])+'</b> · Research only. Priority firms are reviewed first. Unconfirmed contract routes and undated office adverts earn no timing points. No contact permissions change.</p>':''}
 ${Object.hasOwn(research,segment)&&d.intel_summary?`<div class="iband"><b>Original 326 firms</b>${kpi(d.intel_summary.reviewed,'Registry checks')}${kpi(d.intel_summary.sized,'Staff figures')}${kpi(d.intel_summary.pending,'Notice checks pending')}${kpi(d.intel_summary.unknown,'Routes to confirm')}${filter('tradefit',num(d.intel_summary.fit)+' new trade matches →','ilink')}</div>`:''}
 <section id="ibrowse" tabindex="-1"><div class="ifind"><div><h3>Company evidence</h3><small role="status">${num(d.hits)} results · Expand a firm to review sources</small></div>
 <form id="iquery"><select aria-label="Company segment" id="isegment">${Object.entries(options).map(([v,l])=>`<option value="${v}" ${v===segment?'selected':''}>${l}</option>`).join('')}</select>
 <input id="itext" aria-label="Search by name, number, trade or town" placeholder="Name, number, trade or town" maxlength="100" value="${esc(query)}"><button class="btn" type="submit">Search</button></form></div>
 ${d.results.map(company).join('')||'<p>No companies match this view.</p>'}
 <div class="ifoot"><button class="btn" type="button" data-ipage="-20" ${!offset?'disabled':''}>Previous</button><span>${d.hits?num(offset+1)+'–'+num(offset+d.results.length)+' of '+num(d.hits):'0 firms'}</span><button class="btn" type="button" data-ipage="20" ${offset+20>=d.hits?'disabled':''}>Next</button></div>
 </section><p class="inote">New qualifications and reasons tracked from ${esc(stamp(d.tracking))} London. Filing checks include documents with no usable figures. A published address does not confirm delivery.</p></div>`;
 }
 async function refresh(reset=false,jump=false){
 if(reset)clear();
 const seq=++version;clearTimeout(timer);
 const shown=()=>document.getElementById('intel-root');
 const keep=new Set([...document.querySelectorAll('.ifirm[open]')].map(n=>n.dataset.company));
 try{
 const {data,error}=await db.rpc('aurel_trade_work',{action_name:'intelligence',arg:{segment,search:query,offset}});
 if(seq!==version||!shown())return;
 if(error||!data?.totals)throw Error('Unable to load dashboard');
 report=data;failure=false;
 }catch{if(seq!==version||!shown())return;failure=true;if(jump)report=null}
 const root=shown();if(!root)return;
 root.innerHTML=render();for(const n of root.querySelectorAll('.ifirm'))if(keep.has(n.dataset.company))n.open=true;
 if(jump){const browse=document.getElementById('ibrowse');browse?.focus({preventScroll:true});browse?.scrollIntoView({block:'start'})}
 function recheck(){if(version!==seq||!shown())return;if(document.hidden||document.activeElement?.closest('#iquery')||document.getElementById('itext')?.value!==query&&report)timer=setTimeout(recheck,30000);else refresh()}
 timer=setTimeout(recheck,300000);
 }
 const start=()=>{if(!document.getElementById('intel-root'))return;refresh(true)};
 document.addEventListener('click',e=>{const btn=e.target.closest('#intel-root button');if(!btn)return;
 if(btn.hasAttribute('data-intel-refresh')){refresh();return}
 if(btn.dataset.segment){segment=btn.dataset.segment;offset=0;query='';refresh(false,true)}
 if(btn.dataset.ipage){offset=Math.max(0,offset+Number(btn.dataset.ipage));refresh(false,true)}
 });
 document.addEventListener('change',e=>{if(e.target.id==='isegment'){segment=e.target.value;offset=0;refresh(false,true)}});
 document.addEventListener('submit',e=>{if(e.target.id!=='iquery')return;e.preventDefault();e.stopPropagation();query=document.getElementById('itext').value.trim();segment=document.getElementById('isegment').value;offset=0;refresh(false,true)},true);
 return {start,clear,render};
}
