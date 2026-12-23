// One server snapshot, bounded UK periods and no background polling or writes.
const gbp=new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP',minimumFractionDigits:0,maximumFractionDigits:2});
const money=v=>gbp.format(v);
const date=v=>new Date(v).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'Europe/London'});
const timestamp=v=>v?new Date(v).toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Europe/London'})+' UK':'No observation';
const percent=(a,b)=>b>0?(100*a/b).toFixed(1)+'%':'—';
const target=100000;
const periods={today:'Today',week:'Last seven days',month:'This month',quarter:'This quarter',jan:'Jan 2027',feb:'Feb 2027',mar:'Mar 2027',q1:'Q1 2027'};
const metrics=['attempts','conversations','booked','held','proposals','sent','replies','wins','losses','signed','projected','weighted','earned','collected','invoiced','cost','demand','missing_days'];

export function summarise(rows,period){
 const partners=rows.filter(r=>r.name===period);
 if(partners.length!==2||!['Sam','Neil'].every(n=>partners.some(r=>r.owner===n))||
    partners.some(r=>!r.lo||r.lo!==partners[0].lo||!r.through||r.through!==partners[0].through||metrics.some(k=>!Number.isFinite(r[k])||r[k]<0)))throw Error('Incomplete figures');
 const totals=Object.fromEntries(metrics.map(k=>[k,partners[0][k]+partners[1][k]]));
 return {...totals,partners,lo:partners[0].lo,through:partners[0].through,
    winRate:percent(totals.wins,totals.wins+totals.losses),reach:percent(totals.conversations,totals.attempts)};
}

export function warnings(d){
 const list=[],p=d.pipeline,b=d.bills,o=d.operations;
 const add=(headline,detail,view,label)=>list.push({headline,detail,view,label});
 const release=d.checks.filter(k=>k.area==='Before release');
 if(o.held&&(o.armed||o.mail_enabled))add('Check campaign switches immediately','A sending control is active while outreach is held. Inspect both schedules and master settings.','mailboxes','Mailboxes');
 if(o.unhandled)add('Review outstanding replies',o.unhandled+' mail records still need a decision. Check for objections first.','mailboxes','Mailboxes');
 if(o.payment_review)add('Reconcile card activity',o.payment_review+' payment records need a check. Resolve provider outcomes before posting further receipts.','commercial','Check billing');
 if(o.waiting)add('Review delivery evidence',o.waiting+' partner submissions await approval or correction.','delivery','Review work');
 if(o.due_steps)add('Check delivery deadlines',o.due_steps+' actions due today or overdue, including submitted work awaiting a decision.','commercial','Check projects');
 if(o.unsigned)add('Check signature status',o.unsigned+' approved scopes have an expired offer or a completion event to verify against the signed original.','commercial','Open agreements');
 if(o.unbilled)add('Review first invoices',o.unbilled+' signed agreements have no posted invoice yet. Check deposits and contract dates.','commercial','Check billing');
 if(o.reviews)add('Plan client reviews',o.reviews+' open reviews are due within 30 days or already overdue. Check outcomes and ongoing support.','commercial','Projects');
 if(d.departments.length!==11||d.departments.some(t=>t.stale))add('Check departmental refresh','A measure is missing or older than five hours. Confirm the latest run before relying on it.','january','January review');
 if(release.length)add(release.length+' launch checks open',release.map(k=>k.owner+' · '+k.label).join('\n'),'performance','Review evidence');
 if(o.connected<2)add('Check mailbox access',o.connected+' of two connected without a recorded issue. Check the sender in each account.','mailboxes','Mailboxes');
 if(b.late_invoices)add('Reconcile '+money(b.overdue)+' overdue',b.late_invoices+' invoices have an outstanding balance past the due date. Match receipts before any further action.','money','Finance');
 if(p.late||p.missing)add('Correct the open pipeline',p.late+' next steps late or missing. '+p.missing+' estimates excluded for missing probability or missing or past dates. Check the same deals for both issues.','money','Finance');
 if(o.due_tasks||o.draft_notes||o.draft_tasks)add('Review conversation work',o.due_tasks+' actions due, '+o.draft_notes+' notes and '+o.draft_tasks+' drafts awaiting review.','conversations','Conversations');
 if(p.renewals)add('Prepare support reviews',p.renewals+' support agreements end in the next 30 days. Review evidence of value and available capacity.','money','Finance');
 if(p.uncosted)add('Confirm delivery costs',p.uncosted+' open or won projects lack a direct cost estimate.','money','Finance');
 if(!p.open_deals)add('No open opportunities recorded','Check the enquiry inbox and latest reviewed conversations. Add an opportunity only with a supported next step.','inbox','Enquiries');
 return list;
}

// The duties are rules. All recommendations are shown to an operator and have no release authority.
const paths={
 '01':['performance','Review controls','Choose a single release blocker and record who will resolve it.'],
 '02':['performance','Check research','Diagnose repeat website or identity failures before adding more records.'],
 '03':['january','Review firms','Separate evidence of activity from confirmed buying requirements.'],
 '04':['evidence','Tender evidence','Review recent award dates and the named supplier before accepting the signal.'],
 '05':['january','Check routes','Check alternatives first and leave unverified decision makers unconfirmed.'],
 '06':['performance','Search checks','Compare attended reviews with the source page and its booking path.'],
 '07':['money','Finance','Separate delivery costs from overhead and confirm an agreed scope before quoting.'],
 '08':['performance','Operations checks','Verify recovery and handover evidence before recording completion.'],
 '09':['conversations','Review notes','Record the baseline and the next measurable outcome.'],
 '10':['performance','Review controls','Record dated checks for each firm and preserve objections.'],
 '11':['inbox','Review sources','Verify the source of any introductions before attributing a referral.']
};
export function triage(d){
 return d.departments.map(t=>{
   const prior=t.previous!=null&&t.previous_day;
   const change=prior?t.value-t.previous:null;
   const risk=change>0&&t.task!=='11';
   const unresolved=t.decision!=='Reviewed';
   const overdue=unresolved&&t.due<d.today;
   const priority=t.stale?0:overdue?1:unresolved&&['10','01'].includes(t.task)?2:risk?3:t.decision==='Recheck'?4:unresolved?5:6;
   let reason=['Refresh required','Past due','Release check','Backlog increased','Recheck','Review due','Reviewed'][priority];
   const [view,label,hint]=paths[t.task]||['january','January review','Check the evidence and record the decision.'];
   let recommendation=hint;
   if(t.task==='07'&&d.bills.late_invoices)recommendation='Reconcile '+money(d.bills.overdue)+' overdue against receipts before assessing available cash.';
   if(t.task==='09'&&d.operations.due_tasks)recommendation='Review '+d.operations.due_tasks+' internal actions due before starting new drafts.';
   if(t.task==='01'&&d.pipeline.missing)recommendation='Correct '+d.pipeline.missing+' incomplete or dated estimates before reviewing the forecast.';
   if(t.task==='10'&&d.coverage.unscreened)recommendation=d.coverage.unscreened+' firms remain unscreened. Verify the intended pilot subset before considering any call.';
   if(t.stale)recommendation='Refresh the departmental review before deciding.';
   return {...t,change,priority,reason,view,label,recommendation};
 }).sort((a,b)=>a.priority-b.priority||a.due.localeCompare(b.due)||a.task.localeCompare(b.task));
}

export function executive({root,db,esc,notify}){
 const life=new AbortController(),opts={signal:life.signal};
 let data,period='month',busy=false,edited=false;
 const live=()=>!life.signal.aborted&&root.isConnected;
 const stop=()=>{life.abort();data=null;edited=false;root.replaceChildren()};
 const dirty=()=>edited;
 const nav=(view,label)=>`<button type="button" data-nav="${esc(view)}">${esc(label)}</button>`;
 const stat=(v,label,detail)=>`<div class="ops-stat"><strong>${esc(v)}</strong><b>${esc(label)}</b><small>${esc(detail)}</small></div>`;
 const panel=(title,body)=>`<section class="panel stack"><h2>${esc(title)}</h2>${body}</section>`;
 const table=(columns,rows)=>`<div class="ops-table" role="region" aria-label="${esc(columns[0])}" tabindex="0"><table><thead><tr>${columns.map(s=>`<th scope="col">${esc(s)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map((x,i)=>i===0?`<th scope="row">${esc(x)}</th>`:`<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
 function departments(){
   return triage(data).map(t=>{
     const delta=t.change==null?'Awaiting a prior UK day':(t.change>0?'+':'')+t.change+' since '+date(t.previous_day);
     return `<details><summary>${esc(t.department)} · ${esc(t.reason)} · ${esc(t.lead)}<br>${esc(t.metric)} · ${esc(t.value)} <small>(${esc(delta)})</small></summary>
       <div class="stack"><div><b>${esc(t.objective)}</b><p>${esc(t.detail)}</p></div>
       <div class="ops-capacity"><strong>Recommended next step</strong><p>${esc(t.recommendation)}</p></div>
       <small>Due ${date(t.due)} · Measured ${timestamp(t.observed)}${t.decision?' · '+esc(t.decision)+' by '+esc(t.reviewer)+' on '+timestamp(t.decided):''}</small>
       <div class="row">${nav(t.view,t.label)}${t.view!=='january'?nav('january','Department review'):''}</div>
       ${['Sam','Sam + Neil'].includes(t.lead)&&!t.stale?`<form class="stack" data-dept="${esc(t.task)}"><label>Internal decision<select name="decision" required><option value="">Choose</option><option>Reviewed</option><option>Recheck</option></select></label>
       <label>Evidence and next step<textarea name="why" required minlength="10" maxlength="500" placeholder="Give evidence and name the next step. Omit customer details and credentials."></textarea></label>
       <div><button class="primary" type="submit">Record decision</button></div></form>`:''}</div></details>`;
   }).join('');
 }
 function score(){
   const x=summarise(data.totals,period),total={owner:'Team',...x};
   const rows=[...x.partners,total];
   const future=x.lo>data.today;
   return `<div class="row ops-between"><h2>${esc(periods[period])}</h2><span class="muted">${date(x.lo)} – ${date(x.through)} UK</span></div>
    <p class="muted">${future?'This is a future period. Only planned work is shown.':'Actuals through '+date(x.through<data.today?x.through:data.today)+'. Activity counts use the date logged in Trade calls and Mailboxes. Financial results use Finance.'}</p>
    <div class="ops-stats">
     ${stat(future?'—':money(x.signed),'Signed one-off fees',future?'Awaiting decisions':x.wins+' won · '+x.losses+' lost · '+x.winRate+' win rate')}
     ${stat(money(x.weighted),'Weighted open fees',x.projected+' dated deals')}
     ${stat(future?'—':money(x.earned),'Revenue earned',future?'Awaiting entries':money(x.earned-x.cost)+' after recorded direct costs')}
     ${stat(future?'—':money(x.collected),'Cash received',future?'Awaiting receipts':money(x.invoiced)+' invoiced')}
    </div>
    ${future?'':table(['Activity','Mail sent','Replies','Calls logged','Spoke','Call reach','Booked','Held','Proposals'],rows.map(r=>[r.owner,r.sent,r.replies,r.attempts,r.conversations,percent(r.conversations,r.attempts),r.booked,r.held,r.proposals]))}
    ${table(['Partner','Won','Lost','Signed','Weighted open','Earned','Collected','Start workload'],rows.map(r=>[r.owner,...(future?['—','—','—']:[r.wins,r.losses,money(r.signed)]),money(r.weighted),...(future?['—','—']:[money(r.earned),money(r.collected)]),r.demand.toFixed(1)+' days'+(r.missing_days?' · '+r.missing_days+' unknown':'')]))}
    <p class="muted">Workload counts all estimated days on wins starting in the period. A call counts as reached only when conversation evidence is logged. Win rate uses won and lost decisions. A dash means the period is future or the rate lacks a denominator.</p>`;
 }
 function show(){
   const d=data,p=d.pipeline,b=d.bills,c=d.coverage,o=d.operations,alerts=warnings(d);
   const week=summarise(d.totals,'week'),prev=summarise(d.totals,'lastWeek');
   const q1=['jan','feb','mar','q1'].map(key=>{
    const x=summarise(d.totals,key),goal=key==='q1'?3*target:target;
    return [periods[key],money(goal),x.lo>d.today?'—':money(x.earned),money(Math.max(0,goal-x.earned)),x.lo>d.today?'—':money(x.signed),money(x.weighted)];
   });
   root.innerHTML=`<div class="row ops-between"><div class="eyebrow">Director · ${timestamp(d.asof)}</div><button type="button" data-exec-refresh>Refresh</button></div>
   <header class="ops-banner"><div><div class="eyebrow">Executive review</div><h2>${esc(money(p.open_fees))} open across ${esc(p.open_deals)} deals</h2>
   <p>${esc(money(p.recurring))} active monthly support · ${esc(money(b.outstanding))} outstanding · ${esc(money(b.overdue))} overdue</p>
   <p>${o.held?'Outreach is on hold.':'Check individual channel restrictions.'} ${esc(o.armed)} schedules armed. Email master switch ${o.mail_enabled?'on':'off'}.</p></div>${nav('money','Finance')}</header>
   ${panel('Management priorities',alerts.map(a=>`<div class="ops-item"><div><b>${esc(a.headline)}</b><p class="muted ops-text">${esc(a.detail)}</p></div>${nav(a.view,a.label)}</div>`).join('')||'<p>No current exceptions in these checks.</p>')}
   <section class="panel stack"><div class="row ops-between"><label>Reporting period<select data-exec-period>${Object.entries(periods).map(([k,v])=>`<option value="${k}" ${period===k?'selected':''}>${esc(v)}</option>`).join('')}</select></label>${nav('conversion','Review conversion')}</div><div class="stack" data-exec-score>${score()}</div></section>
   ${panel('Q1 2027 · revenue plan',table(['Period','Target','Earned','Still to earn','Signed fees','Weighted open'],q1)+`<p class="muted">The planning assumption is £100,000 earned each month. Signed and weighted one-off fees are separate indicators. Open fees use the estimated probability and decision date, excluding overdue or missing estimates. Recognition dates can differ. Monthly support is shown separately above.</p>`)}
   <div class="grid">
    ${panel('Seven-day comparison',table(['Measure','Latest seven','Previous seven'],[['Calls logged','attempts'],['Spoke','conversations'],['Reviews held','held'],['Proposals','proposals'],['Wins','wins']].map(([t,k])=>[t,week[k],prev[k]]))+'<small>The latest seven include today so far.</small>')}
    ${panel('January and pilot research',`<h3>${esc(c.routes)} of ${esc(c.firms)} firms have phone, email and a research signal</h3><p>${esc(c.unscreened)} unscreened · ${esc(c.research)} on research hold · ${esc(c.cleared)} with a clear phone status.</p><p class="muted">Research coverage does not give permission to contact anyone.</p><div class="row">${nav('january','Review firms')}${nav('trades','Trade calls')}</div>`)}
   </div>
   ${panel('Department decisions',`<p class="muted">Refreshed on the existing four-hour schedule. Each rule proposes internal work. A review leaves channel controls unchanged. Changes compare with the last recorded prior day.</p>${departments()}`)}
   ${panel('All open checks',d.checks.length?table(['Area','Owner','Evidence required'],d.checks.map(k=>[k.area,k.owner,k.label]))+'<div>'+nav('performance','Record evidence')+'</div>':'<p>No open checklist items returned.</p>')}`;
 }
 async function load(){
   if(!live())return;
   busy=true;data=null;edited=false;
   root.innerHTML='<p role="status">Checking access and calculating the director report…</p>';
   try{
     const result=await db.rpc('aurel_executive',{arg:{cmd:'report'}});
     if(!live())return;
     if(result.error||!result.data||!Array.isArray(result.data.departments)||!Array.isArray(result.data.checks))throw Error();
     data=result.data;show();
   }catch{
     data=null;
     if(live())root.innerHTML='<section class="panel stack"><h2>Executive report unavailable</h2><p>Check director access or try again. No sample totals are displayed.</p><button type="button" data-exec-refresh>Retry</button></section>';
   }finally{busy=false}
 }
 root.addEventListener('input',e=>{if(e.target.closest('form[data-dept]'))edited=true},opts);
 root.addEventListener('click',e=>{
   if(e.target.closest('[data-exec-refresh]')&&!busy&&(!dirty()||window.confirm('Discard unsaved decisions and refresh?')))void load();
 },opts);
 root.addEventListener('change',e=>{
   if(data&&!busy&&e.target.matches('[data-exec-period]')&&Object.hasOwn(periods,e.target.value)){
     period=e.target.value;root.querySelector('[data-exec-score]').innerHTML=score();
   }
 },opts);
 root.addEventListener('submit',async e=>{
   const f=e.target.closest('form[data-dept]');if(!f)return;e.preventDefault();
   if(!live()||busy||!data)return;
   const t=data.departments.find(d=>d.task===f.dataset.dept);
   const decision=f.elements.decision.value,why=f.elements.why.value.trim();
   if(!t||t.stale||!['Sam','Sam + Neil'].includes(t.lead)||!['Reviewed','Recheck'].includes(decision)||why.length<10||why.length>500)return notify('Select a decision and enter 10 to 500 characters of evidence.',true);
   if([...root.querySelectorAll('form[data-dept]')].some(other=>other!==f&&(other.elements.decision.value||other.elements.why.value.trim())))
     return notify('Keep one draft decision open at a time. Copy or clear the other unsaved edits first.',true);
   busy=true;
   const fields=root.querySelectorAll('form[data-dept] :is(button,textarea,select)');
   for(const field of fields)field.disabled=true;
   try{
    const r=await db.rpc('aurel_january_review',{arg:{cmd:'decide',task:t.task,revision:t.revision,decision,why}});
    if(!live())return;
    if(r.error||r.data?.ok!==true)throw Error();
    notify('Decision recorded for internal review.');await load();
   }catch{if(live())notify('Decision unconfirmed. Copy your evidence and refresh to check the current review.',true)}
   finally{busy=false;for(const field of fields)field.disabled=false}
 },opts);
 window.addEventListener('beforeunload',e=>{if(edited){e.preventDefault();e.returnValue=''}},opts);
 window.addEventListener('pagehide',stop,opts);
 void load();
 return {dirty,stop};
}
