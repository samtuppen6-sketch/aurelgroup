import {performance as weekly} from './performance.js?v=ops3';
// Aurel Sales Pro. Server functions derive the operator from the authenticated session.
import {render as review} from './mail.js?v=seq1';
import {render as research} from './tender.js?v=ops1';
import {finance} from './finance.js?v=run1';
const when=t=>t?new Date(t).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Europe/London'}):'—';
const cash=v=>new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP',maximumFractionDigits:2}).format(Number(v||0));
const pct=(a,b)=>b?Math.round(a*1000/b)/10+'%':'—';
const sections={performance:'performance',today:'today',inbox:'inbox',evidence:'evidence',drafts:'drafts',money:'money'};
export function workspace({db,esc,notify,go}){
 let current=null,dirty=false;
 function clear(){current=null;dirty=false}
 async function start(view,me,link){
  const root=document.querySelector('#ops-root'); current=root;dirty=false;
  const live=()=>current===root&&root.isConnected, sam=me==='Sam';
  async function request(kind,arg={}){
   if(!live())throw Error('This view has closed.');
   const {data,error}=await db.rpc('aurel_trade_work',{action_name:'desk_'+kind,arg});
   if(error)throw Error(error.message||'Check your access and try again.');
   if(!live())throw Error('This view has closed.');
   return data;
  }
  const api=(arg)=>request(sections[view],arg);
  const toast=(msg,bad=false)=>{if(live())notify(msg,bad)};
  const openFirm=id=>go('trades',null,id);
  const panel=(title,copy,inner)=>`<section class="panel stack"><h2>${esc(title)}</h2>${copy?`<p class="muted">${esc(copy)}</p>`:''}${inner}</section>`;
  const tile=(v,t,target)=>`<button class="ops-stat" data-nav="${target}"><strong>${esc(v)}</strong><span>${esc(t)}</span></button>`;
  const action=(title,detail,target,label)=>`<div class="ops-item"><div><strong>${esc(title)}</strong><div class="muted">${esc(detail)}</div></div><button data-nav="${target}">${esc(label)}</button></div>`;
  const tools={api,esc,me,toast,openFirm,panel,cash,when,link,setDirty:b=>{dirty=b}};
  function showError(e){if(live())root.innerHTML=`<section class="panel"><h2>Could not open this view</h2><p>${esc(e.message)}</p><button data-nav="${view}">Retry</button></section>`}
  async function checked(btn,fn){btn.disabled=true;try{await fn()}catch(e){toast(e.message,true)}finally{btn.disabled=false}}
  root.addEventListener('input',event=>{if(event.target.closest('form:not([role=search])'))dirty=true});
  async function today(){
   const s=await api({op:'list'}); if(!live())return;
   const c=s.web_checks||{},w=s.week||{};
   const routes={named_award:'Named suppliers',framework:'Framework places',signed:'Signed',bid:'Submitted bid',shortlist:'Shortlisted',unconfirmed:'Pending checks',excluded:'Excluded'};
   const tasks=s.tasks.map(t=>`<div class="ops-item"><div><strong>${esc(t.name)}</strong><p class="muted">${esc([t.owner,t.task||t.outcome,when(t.reply_at||t.next_at||t.due_at),t.gate].filter(Boolean).join(' · '))}</p></div><button data-open-call="${esc(t.id)}">View brief</button></div>`).join('');
   root.innerHTML=`<div class="row ops-between"><div class="eyebrow">${esc(me)} · ${esc(when(s.asof))} UK</div><button data-nav="today">Refresh</button></div>
    <div class="ops-banner"><div><div class="eyebrow">SALES PRO / OPERATIONS</div><h2>${s.held?'All outreach is on hold':'Review channel permissions'}</h2>
    <p>${s.held?'Research, review and internal records remain available. Nothing is released by screening or a date.':'Check clearance and approval before taking any action.'}</p></div><div class="ops-round">${s.held?'Paused':'Check'}</div></div>
    <div class="ops-stats">${tile(s.clear,'Cleared to call','trades')}${tile(s.approved,'Approved emails','mailboxes')}${tile(s.website,'Open enquiries','inbox')}${tile(s.pilot_due,'Pilot checks due','trades')}</div>
    <div class="row">${sam?'<button class="primary" data-nav="executive">Executive review</button><button data-nav="commercial">Proposals &amp; billing</button>':''}<button data-nav="profile">Company profiles</button><button data-nav="delivery">My delivery</button><button data-nav="practice">Practise a deal</button></div>
    <section class="panel stack" data-pulse>${action('Conversations','See tasks and review notes.','conversations','Open conversations')}</section>
    <div class="grid">${panel('Next actions','Replies, reviews and callbacks',tasks||'<div class="empty">No replies or callbacks are due.</div>')}
    ${panel('Needs attention','', 
     action('Website enquiries',s.web_overdue+' overdue'+(sam?(!s.web_status?.enabled?' · Connection pending':s.web_status.issue?' · Check sync':' · Last sync '+when(s.web_status.last_ok)):''),'inbox','Open inbox')+
     (sam?action('Recipient decisions',s.decisions+' to check across '+s.drafts+' held drafts','drafts','Review drafts')+
      action('Contract evidence',s.focus+' original briefs · '+Object.entries(s.focus_groups||{}).map(([k,n])=>n+' '+(routes[k]||k).toLowerCase()).join(' · '),'evidence','See evidence')+
      action('Finance',s.late_deals+' next steps missing or overdue','money','View pipeline'):action('My research','See the evidence for firms assigned to you.','evidence','Review'))+
     action('Pilot screening',s.pilot_due+' of '+s.pilot+' awaiting screening','trades','View list'))}</div>
    ${panel('Mailbox health','Daily allowance is shared by first emails and follow-ups.',s.mailboxes.map(m=>action(m.owner,m.issue?'Connection issue':!m.connected?'Connection outstanding':`Connected · checked ${when(m.checked)} · ${m.used}/15 used`,'mailboxes','Manage')).join(''))}
    ${sam?`<div class="ops-stats">${tile(s.reviews,'Reviews held · 7 days','conversion')}${tile(w.replies,'Replies · 7 days','mailboxes')}${tile(cash(s.signed),'Signed · 7 days','money')}${tile(cash(s.cash),'Collected · 7 days','money')}</div>
     <div class="grid">${panel('Admin checks','These lists are for internal review only.',`<div class="ops-item"><strong>${s.old_tasks} older tasks unchecked</strong><button data-review="tasks">Triage</button></div><div class="ops-item"><strong>${s.privacy_due} privacy reviews due</strong><button data-review="privacy">Check records</button></div><p class="muted">Last 7 days · ${w.sent} sent · ${w.optouts} opt-outs · ${w.bounces} bounced. ${w.issues} unresolved issues. Oldest scan ${when(w.oldest_scan)}.</p>`)}
     ${panel('Data sources · 24 hours','Activity is measured separately from useful results.',`<div><b>Website checks</b><p>${c.checked||0} checks · ${c.errors||0} errors (${pct(c.errors,c.checked)}) · ${c.added||0} additions · ${c.signals||0} signals</p></div>`+s.feeds.map(x=>`<div><b>${esc(({ft:'Find a Tender',cf:'Contracts Finder',vacancies:'Vacancies'})[x.feed]||x.feed)}</b><p>${esc(x.scanned)} scanned · ${esc(x.linked)} linked · ${when(x.last)}</p></div>`).join(''))}</div><div id="internal-checks"></div>`:''}`;
   // Keep the rest of Today available even if review totals cannot be loaded.
   const pulse=root.querySelector('[data-pulse]');
   if(pulse)void (async()=>{
    try{
     const {data:r,error}=await db.rpc('aurel_conversations',{arg:{cmd:'pulse'}});
     if(error||![r.due,r.notes,r.drafts].every(Number.isSafeInteger))throw Error();
     if(live()&&pulse.isConnected)pulse.innerHTML=action('Conversations',r.due+' tasks due · '+r.notes+' notes and '+r.drafts+' drafts awaiting review','conversations','Open conversations');
    }catch{if(live()&&pulse.isConnected)pulse.innerHTML=action('Conversations','Review totals unavailable. Check your workspace.','conversations','Open conversations')}
   })();
   root.querySelectorAll('[data-review]').forEach(b=>b.onclick=()=>checked(b,()=>audit(b.dataset.review,0)));
  }
  async function audit(mode,offset){
   const a=await api({op:mode,offset}),box=root.querySelector('#internal-checks'),privacy=mode==='privacy';
   const states=privacy?['Review pending','Previously provided','Exception documented']:['Keep for review','History only','Resolve duplicate','Check objection'];
   box.innerHTML=panel(privacy?'Priority privacy records':'Overdue task review',privacy?'Record the evidence and next review. A change of recipient requires another check. No notice is sent here.':'Classify each task. Existing history, objections and statuses are preserved.',a.rows.map((r,i)=>`<details><summary>${esc(r.name||r.title)} · ${esc(privacy?(r.changed?'Check recipient':r.notice):r.state||'Unchecked')}</summary>
    <form data-check="${i}" class="stack"><p>${esc(privacy?r.route+' · Company on file since '+when(r.first_seen):r.title+' · '+when(r.due_at))}</p>
    <label>Decision<select name="state" required><option value="">Choose</option>${states.map(s=>`<option ${s===(privacy?(r.changed?'':r.notice):r.state)?'selected':''}>${s}</option>`).join('')}</select></label>
    <label>Evidence or reason<textarea name="memo" maxlength="500" required>${esc(privacy?(r.changed?'':r.evidence):r.memo)}</textarea></label>
    ${privacy?`<label>Next review<input type="date" name="review_on" required value="${esc(r.review_on)}"></label>`:''}<button class="primary">Record review</button></form></details>`).join('')+(!privacy?`<div class="row">${offset?'<button data-off="'+(offset-40)+'">Previous</button>':''}${a.rows.length===40?'<button data-off="'+(offset+40)+'">Next 40</button>':''}</div>`:''));
   box.scrollIntoView({block:'start'});
   box.querySelectorAll('[data-off]').forEach(b=>b.onclick=()=>checked(b,()=>audit(mode,Number(b.dataset.off))));
   box.querySelectorAll('form').forEach(form=>form.onsubmit=e=>{e.preventDefault();const r=a.rows[form.dataset.check],v=Object.fromEntries(new FormData(form));
    checked(form.querySelector('button'),async()=>{await api(privacy?{op:'note_privacy',id:r.id,revision:r.revision,notice:v.state,evidence:v.memo,review_on:v.review_on}:{op:'task',id:r.id,...v});dirty=false;form.closest('details').querySelector('summary').textContent=(r.name||r.title)+' · '+v.state;form.closest('details').open=false;toast('Saved internally. Refresh to update totals.')})});
  }
  async function inbox(offset=0){
   const d=await api({op:'list',offset}),h=d.health||{},c=d.counts||{};
   if(!live())return;
   root.innerHTML=`<div class="row ops-between"><div class="eyebrow">Requests only · marketing disabled</div><button data-nav="inbox">Refresh</button></div>
    <div class="ops-stats">${tile(c.open,'Open requests','inbox')}${tile(c.overdue,'Overdue','inbox')}${tile(c.due_soon||0,'Due soon','inbox')}${tile(c.fulfilled,'Completed','inbox')}</div>
    ${{true:`<p class="muted">${h.enabled?'Last sync '+when(h.last_ok):'Sync pending'} · ${esc(h.issue||'No current alert')} · ${c.tests||0} test records · ${c.unconfirmed||0} need review</p>`,false:''}[sam]}
    <p class="muted">Sam aims to reply within one working day. Calculator addresses can only be used for the requested breakdown. These controls record work already done. They never contact anyone.</p>
    ${d.items.map((i,n)=>`<section class="panel stack"><div class="row ops-between"><h2>${esc(i.company||i.name||'Restricted submission')}</h2><span class="pill">${esc(i.purpose)} · ${esc(i.status)}</span></div>
      <div class="muted">${esc(i.owner)} · Received ${when(i.received_at)} · ${i.first_reply_at?'Recorded '+when(i.first_reply_at):'Due '+when(i.due_at)} ${i.overdue?' · Overdue':''}</div>
      <div class="ops-text">${esc(i.subject)}</div><div>${esc(i.email)} ${esc(i.name)}</div>
      <div class="muted">${esc([i.source,i.landing_page,i.campaign].filter(Boolean).join(' · '))}</div>
      <div class="row">${i.status==='open'?`<button data-item="${n}" data-op="complete">Record completed response</button>`:''}
      ${sam&&i.purpose==='review'&&i.status==='open'?`<button data-item="${n}" data-op="assign">Assign to ${i.owner==='Sam'?'Neil':'Sam'}</button>`:''}
      ${sam&&i.purpose==='review'&&['open','fulfilled'].includes(i.status)?`<button class="primary" data-item="${n}" data-op="deal">View or add deal</button>`:''}
      ${sam&&['open','unconfirmed'].includes(i.status)?`<button data-item="${n}" data-op="test">Mark as test</button>`:''}</div></section>`).join('')||'<div class="panel empty">No requests on this page. Check sync health before drawing conclusions.</div>'}
      <div class="row">${offset?`<button data-page="${offset-100}">Previous</button>`:''}${d.items.length===100?`<button data-page="${offset+100}">Next</button>`:''}</div>
      ${sam?panel('Enquiries by source','Campaign or page data depends on the visitor’s preferences. See Finance for wins and margin.',(d.attribution||[]).map(a=>`<div><b>${esc([a.week,a.source||'Unknown',a.landing_page,a.campaign].filter(Boolean).join(' · '))}</b><p>${esc(a.enquiries)} requests · ${esc(a.replied)} replied · ${esc(a.within_deadline)} on time</p></div>`).join('')||'<p class="muted">No attributable enquiries yet.</p>'):''}`;
   root.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>checked(b,()=>inbox(Number(b.dataset.page))));
   root.querySelectorAll('[data-item]').forEach(b=>b.onclick=()=>checked(b,async()=>{
    const i=d.items[Number(b.dataset.item)],op=b.dataset.op;
    if(op==='deal')return go('money',{inquiry:i.id,title:i.company||'Website review',owner:i.owner});
    if(op==='test'&&!confirm('Permanently remove the personal details of this test receipt from Sales Pro?'))return;
    if(op==='complete'&&!confirm('Confirm that the requested response has already been provided. No message will be sent.'))return;
    await api({op,id:i.id,updated_at:i.updated_at,...(op==='assign'?{owner:i.owner==='Sam'?'Neil':'Sam'}:{})});toast('Internal record updated');await inbox(offset);
   }));
  }
  try{if(view==='today')await today();else if(view==='inbox')await inbox();else await ({performance:weekly,drafts:review,evidence:research,money:finance})[view](root,tools)}catch(e){showError(e)}
 }
 return {start,clear,dirty:()=>dirty};
}
