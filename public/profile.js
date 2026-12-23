// Company research is read-only and never grants permission to contact a firm.
const day=v=>String(v||'').slice(0,10);
const valid=v=>/^\d{4}-\d{2}-\d{2}$/.test(day(v))&&Number.isFinite(Date.parse(day(v)))&&new Date(day(v)).toISOString().slice(0,10)===day(v);
const date=v=>valid(v)?new Date(day(v)).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):'Date unknown';
const age=(v,today)=>valid(v)&&valid(today)?(Date.parse(day(today))-Date.parse(day(v)))/86400000:Infinity;
const fresh=(v,today,limit)=>age(v,today)>=0&&age(v,today)<=limit;
const money=new Intl.NumberFormat('en-GB',{currency:'GBP',style:'currency',maximumFractionDigits:2});
const positive=v=>Number.isFinite(v)&&v>=0;
const safe=raw=>{try{const u=new URL(raw);if(u.protocol==='https:'&&!u.username&&!u.password)return u.href}catch{}return ''};
const label={headcount:'Headcount',turnover:'Turnover',admin_function:'Office function',multi_site:'Multiple locations',operations_workflow:'Workflow',field_teams:'Field teams',expansion:'Expansion'};
const kinds={'Supplier · signed':'Signed award record','Supplier · named_award':'Named supplier','Supplier · framework':'Framework place','Employer to check':'Employer match to check'};
export function evidenceState(s,today){
 if(s.status==='Rejected')return 'Excluded';
 if(s.ending&&(!valid(s.ending)||day(s.ending)<today))return 'Term ended or unclear';
 if(!valid(s.published)||day(s.published)>today)return 'Check publication date';
 if(s.kind==='Employer to check'&&!fresh(s.published,today,30))return 'Older vacancy';
 if(!valid(s.review_after)||day(s.review_after)<today||!safe(s.source))return 'Recheck source';
 return s.status==='Accepted'?'Reviewed evidence':'Pending review';
}
export function priority(f,today){
 if(valid(f.due)&&f.due<=today)return [0,'Internal task due'];
 if(f.review==='Park'&&valid(f.reviewAfter)&&f.reviewAfter>today)return [8,'Parked until '+date(f.reviewAfter)];
 if(f.expired||valid(f.reviewAfter)&&f.reviewAfter<=today)return [1,'Recheck evidence'];
 if(f.cohort==='A'&&!f.review)return [2,'First partner review'];
 if(f.pending&&fresh(f.latest,today,30))return [3,'Recent source to verify'];
 if(f.pending)return [4,'Evidence to check'];
 if(f.cohort&&!f.review)return [5,'Partner review'];
 if(f.accepted)return [6,'Reviewed signals'];
 return [7,'Research profile'];
}
export function ranked(firms,today,query='',filter='all'){
 const test=query.trim().toLowerCase();
 return firms.filter(f=>(!test||[f.name,f.alias,f.reg,f.trade,f.owner].some(s=>String(s||'').toLowerCase().includes(test)))&&
  (filter==='all'||(filter==='due'&&priority(f,today)[0]<2)||(filter==='pending'&&f.pending>0)||(filter==='first'&&f.cohort==='A')||(filter==='accepted'&&f.accepted>0)))
  .sort((a,b)=>priority(a,today)[0]-priority(b,today)[0]||(a.due||'').localeCompare(b.due||'')||
    (b.latest||'').localeCompare(a.latest||'')||a.name.localeCompare(b.name));
}
export function comparisons(d){
 const f=d.comparison,rows=[];
 if(!f||!valid(f.prior)||!valid(f.date)||f.prior>=f.date||f.date>d.today||!safe(f.source))return rows;
 for(const k of ['staff','turnover']){
  const before=f[k==='staff'?'priorStaff':'priorTurnover'],now=f[k],fmt=n=>k==='staff'?String(n):money.format(n);
  if(!positive(now)||!positive(before)||now!==d[k])continue;
  const pct=before?(now/before-1)*100:null;
  const change=now===before?'unchanged':(now>before?'up ':'down ')+fmt(Math.abs(now-before))+(pct===null?'':' ('+Math.abs(pct).toFixed(1)+'%)');
  rows.push((k==='staff'?'Employees':'Turnover')+' · '+fmt(before)+' to '+fmt(now)+' · '+change);
 }
 return rows;
}
export function questions(d){
 const q=[],latest=d.timeline.find(t=>t.note);
 if(latest?.questions)q.push(latest.questions);
 if(!d.reviewRoleSource||!fresh(d.current.officersChecked,d.today,30))q.push('Who runs the work day to day, and who can approve a change or budget?');
 const verified=d.signals.filter(s=>evidenceState(s,d.today)==='Reviewed evidence');
 if(verified.some(s=>s.kind==='Supplier · framework'))q.push('Has any work actually been called off under the framework?');
 if(verified.some(s=>s.kind==='Supplier · signed'||s.kind==='Supplier · named_award'))q.push('What scope, if any, is this company delivering, and how is it handed over?');
 if(verified.some(s=>s.kind==='Employer to check')||d.jobs.length)q.push('Is the role still open, and is it a replacement or additional capacity?');
 if(d.operations.some(r=>['field_teams','multi_site'].includes(r.kind)))q.push('How do teams pass completed work back to the office?');
 if(comparisons(d).length)q.push('What has changed since the last filed period?');
 q.push('Which outcome matters most right now, and how would you measure it?');
 return q.slice(0,4);
}
export function profile({root,db,esc,notify,initial}){
 const life=new AbortController(),opts={signal:life.signal};
 const live=()=>!life.signal.aborted&&root.isConnected;
 let seq=0,directory=null,search='',filter='all',limit=14;
 const el=k=>root.querySelector('[data-pf="'+k+'"]');
 const link=(href,title='Source')=>safe(href)?`<a href="${esc(safe(href))}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${esc(title)} ↗</a>`:'';
 const button=(k,text,id='')=>`<button type="button" data-pick="${k}" data-id="${esc(id)}">${esc(text)}</button>`;
 const panel=(title,content)=>`<section class="panel stack"><h3>${esc(title)}</h3>${content}</section>`;
 const item=(title,desc,extra='')=>`<div class="ops-item"><div><strong>${esc(title)}</strong><p class="muted ops-text">${esc(desc)}</p></div>${extra}</div>`;
 const badge=f=>esc([f.reg,f.alias,f.owner,f.trade,f.gate].filter(Boolean).join(' · '));
 function results(){
  const {firms,today}=directory;
  const rows=ranked(firms,today,search,filter);
  el('count').textContent=rows.length+' companies';
  el('rows').innerHTML=rows.slice(0,limit).map(f=>`<div class="ops-item"><div><strong>${esc(f.name)}</strong><p class="muted">${badge(f)}</p>
    <small>${esc(priority(f,today)[1])}${f.pending?' · '+esc(f.pending)+' pending':''}${f.latest?' · Published '+date(f.latest):''}</small></div>
    ${button('firm','View profile',f.firm)}</div>`).join('')+(rows.length>limit?button('more','Show more'):rows.length?'':'<p>No matches in this view.</p>');
 }
 function list(d){
  directory=d;
  const total=key=>d.firms.reduce((n,f)=>n+(f[key]||0),0);
  root.innerHTML=`<div class="ops-banner"><div><div class="eyebrow">Research · ${esc(d.operator)}</div><h2>Company profiles</h2><p>Check the source, timing and decision process before considering a fit. A signal alone cannot establish customer need or permission to approach.</p></div>${button('refresh','Refresh')}</div>
   <div class="ops-stats">${[[d.firms.length,'Companies'],[total('pending'),'Evidence items to check'],[total('expired'),'Reviewed items to revisit'],[total('accepted'),'In-date reviewed items']].map(([n,t])=>`<div class="ops-stat"><strong>${esc(n)}</strong>${t}</div>`).join('')}</div>
   <section class="panel stack"><div class="grid"><label>Find a company<input type="search" data-pf="find" value="${esc(search)}" placeholder="Name, alias, trade, owner or number" autocomplete="off"></label>
   <label>Review list<select data-pf="filter">${[['all','All firms'],['due','Due tasks or rechecks'],['first','First partner group'],['pending','Pending evidence'],['accepted','Reviewed evidence in date']].map(([v,t])=>`<option value="${v}" ${v===filter?'selected':''}>${t}</option>`).join('')}</select></label></div>
   <div class="row ops-between"><strong role="status" data-pf="count"></strong><small>Due work first, then the first partner group and recent publications</small></div><div data-pf="rows"></div></section>`;
  results();
 }
 function detail(d){
  const f=d.current,stats=comparisons(d),cmp=d.comparison;
  const evidence=d.signals.filter(s=>s.status!=='Rejected');
  const provenance=(url,v)=>link(url)+' '+(v?' · '+date(v):'');
  const contact=[d.hasPhone?'Office line on file':'Phone gap',d.hasEmail?'Email on file':'Email gap',f.gate].join(' · ');
  const signals=evidence.map(s=>{
   const notes=[evidenceState(s,d.today),'Published '+date(s.published),s.ending&&'End '+date(s.ending),s.signed&&'Signed '+date(s.signed),
    s.buyer&&'Buyer · '+s.buyer,s.proof,s.review_after&&'Review by '+date(s.review_after)].filter(Boolean);
   return item(kinds[s.kind]||s.kind,notes.join('\n'),link(s.source));
  }).join('');
  const roles=item(Number.isInteger(d.directors)?d.directors+' listed director'+(d.directors===1?'':'s'):'Officer list incomplete',
    [d.registryState,'Checked '+date(d.registryDate),!fresh(d.registryDate,d.today,30)&&'Recheck officers'].filter(Boolean).join(' · '),link(d.registrySource,'Register'))+
    (d.role?item('Role to verify',d.role+' · '+date(d.roleAsOf),link(d.roleSource)):'')+
    (d.roleRationale?item('Partner review',d.roleRationale,link(d.reviewRoleSource)):'')+
    '<small>Holding office alone does not establish purchasing authority.</small>';
  const trading=d.aliases.map(a=>item('Reviewed trading name',a.alias+' · '+date(a.checked),link(a.evidence))).join('')+
    (d.suggestedName&&!d.aliases.some(a=>a.alias===d.suggestedName)?item('Trading name to check',d.suggestedName,link(d.suggestedSource)):'');
  const scale=item('Employees',positive(d.staff)&&safe(d.staffSource)?d.staff+' · '+(valid(d.staffPeriod)?'Period ending '+date(d.staffPeriod):'Check reporting period'):'No sourced figure',link(d.staffSource,'Staff source'))+
    item('Turnover',positive(d.turnover)&&safe(d.turnoverSource)?[money.format(d.turnover),d.turnoverYear,d.turnoverBasis].filter(Boolean).join(' · '):'No sourced figure',link(d.turnoverSource,'Turnover source'))+
    (stats.length?item('Comparable annual periods',[date(cmp.prior)+' to '+date(cmp.date),...stats,'Checked '+date(cmp.checked),(!valid(cmp.next)||day(cmp.next)<=d.today)&&'Refresh comparison before use'].filter(Boolean).join('\n'),link(cmp.source,'Filing')):'<p class="muted">No matched annual comparison available.</p>')+
    '<small>Filed figures describe past periods. Confirm current size and circumstances separately.</small>';
  const jobs=d.jobs.map(j=>item(j.title,[(!fresh(j.checked_on,d.today,30)||!valid(j.deadline)||day(j.deadline)<d.today)?'Historic or unclear status':'Reconfirm availability','Checked '+date(j.checked_on),'Deadline '+date(j.deadline)].join(' · '),link(j.source))).join('');
  const ops=d.operations.map(s=>item(label[s.kind]||'Operating evidence',[(fresh(s.checked_at,d.today,30)?'Checked ':'Recheck · ')+date(s.checked_at),s.claim].filter(Boolean).join('\n'),link(s.source))).join('');
  const context=[d.careers&&link(d.careers,'Careers')&&'Careers '+provenance(d.careers,d.careersChecked),d.groupSource&&link(d.groupSource,'Group')&&'Group '+provenance(d.groupSource,d.groupChecked)].filter(Boolean).join(' · ');
  const timeline=d.timeline.map(t=>item(t.label+' · '+date(t.stamp),[t.note,t.next_step].filter(Boolean).join('\n'))).join('');
  root.innerHTML=`<header class="panel stack"><div class="row ops-between">${button('back','‹ Companies')}${button('firm','Refresh profile',f.firm)}</div>
    <div><div class="eyebrow">${esc([f.pool,f.cohort&&'Group '+f.cohort,d.town].filter(Boolean).join(' · '))}</div><h2>${esc(f.name)}</h2><p class="muted">${badge(f)}</p></div>
    <div class="row">${link(d.website,'Business website')}<button type="button" data-talk-firm="${esc(f.firm)}" class="primary">Conversations &amp; tasks</button><button type="button" data-nav="january">January review</button></div>
    <p class="warn">${esc(contact)}. Research only. Check all existing restrictions.</p></header>
   <div class="grid">${panel('Review priority',`<p><span class="pill">${esc(priority(f,d.today)[1])}</span></p>
     <p>${esc(f.review||'No partner decision')}${f.reviewAfter?' · Review '+date(f.reviewAfter):''}</p>
     <p>${esc(f.pending)} pending · ${esc(f.accepted)} reviewed in date · ${esc(f.expired)} to revisit</p>
     <p class="muted">Use January review to verify sources. Refresh rereads monitored data and checks dates. It does not revisit external sites.</p>`)}
    ${panel('Questions to resolve',questions(d).map(q=>`<p class="ops-text">${esc(q)}</p>`).join(''))}</div>
   <div class="grid">${panel('Identity and decision roles',trading+roles)}${panel('Scale and changes',scale)}</div>
   ${panel('Supplier records and employer matches','<p class="muted">A framework place does not confirm a call-off. A named supplier may share an award. Verify the entity, term and scope separately.</p>'+(signals||'<p>No available records.</p>'))}
   <div class="grid">${panel('Recruitment and operations',(jobs+ops||'<p>No verified operating details available.</p>')+(context?'<p>'+context+'</p>':''))}
   ${panel('Approved conversations and email activity',timeline||'<p>No recent history available for this account.</p>')}</div>`;
 }
 async function load(id){
  const token=++seq;directory=null;
  root.innerHTML='<section class="panel" role="status">Checking access and reading the latest research…</section>';
  try{
   const {data,error}=await db.rpc('aurel_firm_profile',{arg:id?{cmd:'detail',firm:id}:{cmd:'list'}});
   if(!live()||seq!==token)return;
   if(error||!data||!['Sam','Neil'].includes(data.operator)||!valid(data.today))throw Error();
   if(id){
    if(data.current?.firm!==id||(data.operator==='Neil'&&data.current.owner!=='Neil'))throw Error();
    detail(data);root.scrollIntoView?.({block:'start'});
   }else{
    if(!Array.isArray(data.firms)||data.operator==='Neil'&&data.firms.some(f=>f.owner!=='Neil'))throw Error();
    list(data);
   }
  }catch{
   if(!live()||seq!==token)return;
   directory=null;root.innerHTML='<section class="panel stack" role="alert">Unable to verify this profile. Refresh the company list or check your access.'+button('refresh','Refresh list')+'</section>';
  }
 }
 root.addEventListener('click',e=>{
  const b=e.target.closest('button[data-pick]');if(!b)return;
  if(b.dataset.pick==='more'&&directory){limit+=30;results();return}
  void load(b.dataset.pick==='firm'?b.dataset.id:null);
 },opts);
 const apply=e=>{
   if(!directory||!['find','filter'].includes(e.target.dataset.pf))return;
   filter=el('filter').value;search=el('find').value;limit=14;results();
 };
 root.addEventListener('input',apply,opts);root.addEventListener('change',apply,opts);
 const stop=()=>{if(life.signal.aborted)return;life.abort();directory=null;search='';root.replaceChildren()};
 window.addEventListener('pagehide',stop,opts);
 void load(initial);
 return {dirty:()=>false,stop};
}
