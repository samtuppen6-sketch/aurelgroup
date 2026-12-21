// Director-only research. All totals and filtering run on the full server-side cohort.
const names={headcount:'Headcount',turnover:'Turnover',admin_function:'Admin function',multi_site:'Multiple sites',field_teams:'Field teams',operations_workflow:'Operations',expansion:'Expansion',signed_award:'Signed awards',vacancy:'Job adverts'};
const choices={fit:'Commercial fit',paired:'Fit with both contacts',all:'All January firms',inventory:'Post-pilot pairs',open:'Original gaps remaining',resolved:'Original gaps filled',pending:'Awaiting screening',ready:'Cleared for calls',pilot:'Pilot',new:'Newly qualified',signals:'New reasons',phone:'Missing phone',email:'Missing email',officers:'Directors found',growth:'Comparable accounts',...names};
const num=x=>Number(x||0).toLocaleString('en-GB');
const percent=(v,total)=>total?Math.round(v*100/total):0;
const stamp=t=>t?new Date(t).toLocaleString('en-GB',{timeZone:'Europe/London',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'Awaiting first run';
export function intelligence({db,esc,money,safeUrl}){
 let report=null, segment='fit', query='', offset=0, version=0, timer, failure=false;
 const clear=()=>{version++;clearTimeout(timer);report=null;segment='fit';query='';offset=0;failure=false};
 const filter=(key,label,cl='')=>`<button type="button" class="${cl}" data-segment="${esc(key)}">${label}</button>`;
 const mark=(ok,text)=>`<span class="imark ${ok?'yes':''}">${ok?'✓':'–'} ${text}</span>`;
 const meter=(n,total)=>`<div class="imeter"><i style="width:${Math.min(100,percent(n,total))}%"></i></div>`;
 const card=(s,t,n,d)=>filter(s,`<span>${t}</span><strong>${num(n)}</strong><small>${d}</small>`,'icard');
 const source=(url,title)=>{const u=safeUrl(url);return u==='#'?'':`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(title)} ↗</a>`};
 const signal=(k)=>names[k]||k;
 function company(r){
 const badges=r.reasons.map(k=>`<span>${esc(signal(k))}</span>`).join('')||'<small>Evidence pending</small>';
 const links=[...new Map(r.evidence.map(e=>[e.source,source(e.source,signal(e.kind)+(e.priority?'':' · historical'))])).values()];
 const notes=[r.identity_note,r.email_review,r.phone_review,r.mail_note,r.phone_note,r.check_headcount?'Conflicting staff figures. Recheck the filing.':'',r.staff||r.why_now,r.award?'Award · '+r.award:'',...(r.context||[]).map(x=>x.claim),r.finding,r.last_at?'Website check · '+stamp(r.last_at)+' · '+String(r.outcome).replaceAll('_',' '):''].filter(Boolean);
 const dir=(r.people||[]).map(p=>[p.name,p.role].filter(Boolean).join(' · ')).join(' / ');
 const change=Object.entries(r.growth||{}).filter(([k,v])=>k.endsWith('_growth_pct')&&v!=null).map(([k,v])=>`${k.startsWith('turnover')?'Turnover':'Headcount'} ${Number(v)>0?'+':''}${Number(v).toFixed(1)}%`);
 return `<details class="ifirm" data-company="${esc(r.company_number)}"><summary><div><b>${esc(r.legal_name)}</b><small>${esc([r.trade,r.location].filter(Boolean).join(' · '))}</small></div><div class="ibadges">${badges}</div><div>${mark(r.has_phone,'Phone')} ${mark(r.has_email,'Email')}</div><span class="igate">${esc(r.gate||'Research hold')}</span></summary>
 <div class="ifacts"><p>${esc(['No. '+r.company_number,r.period?'Accounts to '+r.period:null,r.employees!=null?num(r.employees)+' staff':null,r.turnover!=null?money(r.turnover)+' turnover':null,...change,r.pool,r.owner_name].filter(Boolean).join(' · '))}</p>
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
 function render(){
 if(!report)return `<div class="panel">${failure?'Could not load the director dashboard.':'Loading enrichment…'} ${failure?'<button class="btn" type="button" data-intel-refresh>Retry</button>':''}</div>`;
 const d=report,t=d.totals,u=d.pipeline,open=t.original-t.resolved, pair=t.inventory, short=Math.max(0,600-pair),mix=d.mix||{},top=Math.max(1,...Object.values(mix));
 const kpi=(n,title)=>`<div><b>${num(n)}</b><span>${title}</span></div>`;
 const track=(s,n,total,label)=>filter(s,`<div><b>${label}</b><span>${num(n)} <small>· ${percent(n,total)}%</small></span></div>${meter(n,total)}`,'itrack');
 return `<div class="intel"><div class="ihead"><div><h2>January intelligence</h2><span>UK trades · ${esc(stamp(d.asof))} London · Updates every 5 min</span></div><button class="btn" type="button" data-intel-refresh>↻ Refresh</button></div>
 ${failure?'<div class="iwarn" role="alert">Showing the last successful update. Refresh to retry.</div>':''}
 <section class="ihero"><div><div class="ikicker">POST-PILOT PROSPECTS</div><div class="ibig">${num(pair)} <span>/ 600</span></div><p>Commercial fit with phone and email on file</p>${meter(pair,600)}
 <div class="ifoot"><span>${short?num(short)+' more to reach one month':'One-month target reached'}</span>${filter('inventory','Review firms →')}</div></div>
 <div class="iplan"><b>${(pair/600).toFixed(2)} months</b><p>Potential coverage at 30 new prospects a day over 20 working days.</p><small>Excludes the pilot. Contacts still need verification and screening.</small></div></section>
 <div class="icards">${card('all','January firms',t.firms,num(u.staged)+' in the wider research pool')}${card('fit','Commercial fit',t.fit,num(t.single_reason)+' with one reason')}${card('pending','Awaiting screening',t.pending,'In the call queue')}${card('ready','Cleared for calls',t.ready,num(t.pilot_ready)+' of '+num(t.pilot)+' pilot firms')}</div>
 <div class="iband"><b>Last 24 hours</b>${kpi(u.discovered,'Discovered')}${kpi(u.checked,'Filings checked')}${kpi(t.new_fit,'Newly qualified')}${kpi(t.new_signals,'New reasons')}</div>
 <div class="igrid"><section><h3>Contact coverage</h3>
 ${track('phone',t.phone,t.firms,'Phone on file')}${track('email',t.email,t.firms,'Email on file')}${track('paired',t.fit_paired,t.fit,'Fit with both')}
 <p class="inote">Select phone or email to see qualifying firms missing that detail. ${num(t.unassigned)} phones are outside the call queue.</p>
 <h3>Original contact gaps</h3>${track('resolved',t.resolved,t.original,'Both details found')}<p>${num(t.reviewed)} of ${num(t.original)} reviewed. ${num(t.gap_email)} need an email, ${num(t.gap_phone)} a phone and ${num(t.gap_both)} both.</p>${filter('open','Review '+num(open)+' remaining →','ilink')}</section>
 <section><h3>Why call?</h3><p class="inote">One reason qualifies a business. Firms can appear in several rows.</p>
 ${Object.entries(names).sort((a,b)=>(mix[b[0]]||0)-(mix[a[0]]||0)).map(([k,l])=>filter(k,`<span>${l}</span>${meter(mix[k]||0,top)}<b>${num(mix[k])}</b>`,'ibar')).join('')}
 <div class="ifoot">${filter('officers',num(t.officers)+' with directors','ilink')}${filter('growth',num(t.growth)+' with growth data','ilink')}</div></section>
 <section><h3>Enrichment jobs</h3>${workers(d)}<p class="inote">Last completed run in UK time. ${num(u.assessed)} filings checked overall, ${num(u.extracted)} with figures extracted.</p>
 <div class="ihold">${d.outbound?'Email sending enabled in settings':'Email sending off'} · ${num(t.blocked)} blocked in call queue</div></section></div>
 <section id="ibrowse"><div class="ifind"><div><h3>Company evidence</h3><small>${num(d.hits)} results · Expand a firm to review sources</small></div>
 <form id="iquery"><select aria-label="Company segment" id="isegment">${Object.entries(choices).map(([v,l])=>`<option value="${v}" ${v===segment?'selected':''}>${l}</option>`).join('')}</select>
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
 if(jump)document.getElementById('ibrowse')?.scrollIntoView({block:'start'});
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
