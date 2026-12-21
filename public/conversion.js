// Aggregate, director-only call cohorts. The server decides who can run this report.
const dimensions = {
 trade:'Trade', turnover:'Turnover', headcount:'Headcount', signal:'Reason to call',
 pain:'Operational issue', decision_maker:'Decision-maker reached', owner:'Owner',
 pool:'Call list', month:'First call month'
};
const signals = {
 headcount:'Headcount', turnover:'Turnover', admin_function:'Admin function',
 multi_site:'Multiple sites', field_teams:'Field teams', operations_workflow:'Workflow',
 expansion:'Expansion', signed_award:'Signed contract', vacancy:'Job advert',
 unconfirmed:'No verified reason'
};
const tips = {
 signal:'A firm can appear under several verified reasons. Count it once in the total.',
 pain:'The latest issue recorded in a phone conversation. Unknown includes firms without a conversation.',
 decision_maker:'Yes means a decision-maker was reached at least once. No requires an explicit answer. Other firms remain unknown.',
 turnover:'Reported turnover in pounds. A missing figure stays unknown.',
 headcount:'Reported employees. Conflicting figures appear under Check figures.',
 owner:'Each firm stays with the owner recorded at its first call, including later sales.',
 pool:'Each firm stays with the list recorded at its first call.',
 month:'Later results belong to the month of the first call. Recent groups have had less time to convert.',
 trade:'Each firm appears under one trade. Compare the number called alongside each rate.'
};
const stages = [
 ['called','Firms called','called','firms','listed'],
 ['conversations','Conversations','conversations','called','called'],
 ['booked','Reviews booked','spoke_booked','conversations','spoken to'],
 ['held','Reviews held','booked_held','booked','booked'],
 ['proposals','Proposals','held_proposed','held','held'],
 ['customers','Paying customers','proposed_paid','proposals','proposed']
];
const num = n => Number(n || 0).toLocaleString('en-GB');
const rate = (n,d) => d ? (n/d).toLocaleString('en-GB',{style:'percent',maximumFractionDigits:1}) : '&mdash;';
const monthLabel = m => /^\d{4}-\d{2}$/.test(m) ? new Date(m+'-01T12:00:00Z').toLocaleDateString('en-GB',{month:'short',year:'numeric',timeZone:'Europe/London'}) : m;
const stamp = t => new Date(t).toLocaleString('en-GB',{timeZone:'Europe/London',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
export function conversion({db,esc,money,notify}) {
 let report=null, filters={pool:'',owner:'',month:''}, group='trade', rates=false, ticket=0, failure=false;
 const shown=()=>document.getElementById('conversion-root');
 const clear=()=>{ticket++;report=null;filters={pool:'',owner:'',month:''};group='trade';rates=false;failure=false};
 const cash=n=>Number.isInteger(Number(n||0))?esc(money(n||0)):Number(n).toLocaleString('en-GB',{style:'currency',currency:'GBP'});
 const select=(key,label,choices,current)=>`<label>${label}<select id="cv-${key}" data-cv="${key}">${choices.map(([v,l])=>`<option value="${esc(v)}"${v===current?' selected':''}>${esc(l)}</option>`).join('')}</select></label>`;
 function filtersHtml(){
  const months=(report?.months||[]).map(m=>[m,monthLabel(m)]);
  return `<div class="cv-controls">
   ${select('pool','Call list',[['','All lists'],['Pilot','Pilot'],['January','January'],['Reserve','Reserve']],filters.pool)}
   ${select('owner','Owner',[['','Both owners'],['Sam','Sam'],['Neil','Neil']],filters.owner)}
   ${select('month','First call',[['','All months'],...months],filters.month)}
   <button type="button" class="btn" data-cv-refresh>Refresh</button>
   <small>${report?'Updated '+esc(stamp(report.asof))+' UK time':''}</small></div>`;
 }
 function summary(t) {
  const steps=stages.map(([field,title,success,base,who])=>`<div>
   <span>${title}</span><b>${num(t[field])}</b>
   <small>${rate(t[success],t[base])} of ${num(t[base])} ${who}</small>
   <div class="cv-track" aria-hidden="true"><i style="width:${t.called?Math.min(100,100*t[field]/t.called):0}%"></i></div>
  </div>`).join('');
  return `<section class="cv-journey">
   <header><div><h2>Call to customer</h2><span>${num(t.firms)} firms listed &middot; ${num(t.attempts)} phone attempts</span></div>
   <div class="cv-win"><b>${rate(t.customers,t.called)}</b><span>of firms called became customers</span></div></header>
   <div class="cv-stages">${steps}</div>
   <div class="cv-facts">
   <div><span>Decision-makers reached</span><b>${num(t.reached)}</b></div>
   <div><span>Booked per firm called</span><b>${rate(t.booked,t.called)}</b></div>
   <div><span>Proposal value</span><b>${cash(t.proposal_value)}</b></div>
   <div><span>Cash received</span><b>${cash(t.cash)}</b></div>
   </div>
   ${!t.called?`<p class="cv-note">${!t.firms?'No firms match these filters.':'No calls logged yet. A phone outcome starts the record. Screening and opening a number do not count.'}</p>`:
   `<p class="cv-note">Of ${num(t.conversations)} firms spoken to, ${num(t.decision_unknown)} lack a decision-maker answer and ${num(t.pain_unknown)} lack a recorded operational issue.</p>`}
  </section>`;
 }
 function comparison(t){
  const records=report.rows.filter(r=>r.dim===group);
  const showName=label=>group==='signal'&&Object.hasOwn(signals,label)?signals[label]:group==='month'?monthLabel(label):label.replaceAll('GBP ','\u00a3');
  const cells=r=>`<td>${num(r.firms)}</td><td>${num(r.attempts)}</td><td>${num(r.called)}</td>`+
   stages.slice(1).map(([field])=>`<td>${rates?`${rate(r[field],r.called)}<small>${num(r[field])} / ${num(r.called)}</small>`:num(r[field])}</td>`).join('')+
   `<td>${cash(r.cash)}</td>`;
  return `<section class="cv-compare">
   <div class="cv-heading"><h2>Compare results</h2>
    ${select('group','Group by',Object.entries(dimensions),group)}
    ${select('rates','Outcomes',[['0','Firm counts'],['1','% of firms called']],rates?'1':'0')}
   </div>
   <p>${tips[group]}</p>
   <div class="cv-scroll" role="region" aria-label="Results by ${esc(dimensions[group])}" tabindex="0">
   <table><thead><tr><th scope="col">${esc(dimensions[group])}</th>${['Listed','Attempts','Called','Spoke','Booked','Held','Proposals','Paid','Cash'].map(head=>`<th scope="col">${head}</th>`).join('')}</tr></thead>
   <tbody>${records.map(r=>`<tr><th scope="row">${esc(showName(r.label))}</th>${cells(r)}</tr>`).join('')}</tbody>
   <tfoot><tr><th scope="row">All firms</th>${cells(t)}</tr></tfoot></table></div>
  </section>`;
 }
 function render(){
  if(failure)return '<div class="cv-status" role="alert">Could not load conversion data. <button class="btn" type="button" data-cv-refresh>Try again</button></div>';
  if(!report)return '<div class="cv-status" role="status">Loading call outcomes&hellip;</div>';
  const t=report.rows.find(r=>r.dim==='total')||{};
  return `<div class="cv">${filtersHtml()}${summary(t)}${comparison(t)}
   <details><summary>How these results are counted</summary>
   <p>Listed includes firms awaiting checks. Attempts count phone outcomes, including repeat dials. Each stage counts distinct firms from their first call onwards. A booking counts when logged. Reviews held and payments require separate records.</p>
   <p>The bars show the share of firms called. The percentage below each count shows how many reached that stage at or after the preceding one. A skipped step is never inferred. A dash means there is no denominator.</p>
   <p>Later outcomes stay with the first phone call, even if another channel helped. Use these figures to compare cohorts. Other channels can contribute to a sale. Values use the latest recorded proposal and total cash per firm.</p>
   <p>Uncalled firms use their current profile. Called firms use the evidence and allocation saved at first call.${t.fallback?' '+num(t.fallback)+' called firms have no saved profile and use current data.':''}</p>
   </details></div>`;
 }
 function paint(root,focus){
  root.innerHTML=render();
  if(focus)root.querySelector('#cv-'+focus)?.focus({preventScroll:true});
 }
 async function refresh(root,focus){
  const seq=++ticket;
  root.setAttribute('aria-busy','true');
  try{
   const {data,error}=await db.rpc('aurel_trade_work',{action_name:'conversion',arg:{...filters}});
   if(seq!==ticket||shown()!==root)return;
   if(error||!Array.isArray(data?.rows)||!Array.isArray(data?.months)||!data?.asof)throw Error();
   report=data;failure=false;
  }catch{
   if(seq!==ticket||shown()!==root)return;
   report=null;failure=true;
  }
  root.removeAttribute('aria-busy');paint(root,focus);
 }
 function start(){
  const root=shown();if(!root)return;
  root.onclick=e=>{if(e.target.closest('[data-cv-refresh]'))refresh(root)};
  root.onchange=e=>{
   const key=e.target.dataset.cv,v=e.target.value;
   if(key==='group'&&Object.hasOwn(dimensions,v)){group=v;paint(root,key)}
   else if(key==='rates'){rates=v==='1';paint(root,key)}
   else if(Object.hasOwn(filters,key)){filters[key]=v;refresh(root,key)}
  };
  return refresh(root);
 }
 return {render,start,clear};
}
