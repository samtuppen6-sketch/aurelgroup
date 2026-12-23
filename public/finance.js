// Amounts are validated and added on the server. This module never moves money.
export async function finance(root,{api,esc,me,toast,panel,cash,when,link,setDirty}){
 if(me!=='Sam')throw Error('Director view only.');
 let view,all,entries,day,month,active=null;
 const id=()=>crypto.randomUUID(), sum=(a,k)=>a.reduce((s,r)=>s+Number(r[k]||0),0);
 const days=(a,b)=>Math.floor((Date.parse(a)-Date.parse(b.slice(0,10)))/86400000);
 const stat=(title,val,help='')=>`<div class="ops-stat"><strong>${esc(val)}</strong><span>${esc(title)}</span><small>${esc(help)}</small></div>`;
 const options=(items,value)=>items.map(a=>`<option ${value===a?'selected':''}>${esc(a)}</option>`).join('');
 const label=(title,control)=>`<label>${esc(title)}${control}</label>`;
 const input=(t,k,v='',type='text',attr='')=>label(t,`<input type="${type}" name="${k}" value="${esc(v)}" ${attr}>`);
 const amount=(t,k,v,attr='')=>input(t,k,v,'number','min="0" step="0.01" '+attr);
 const formdata=f=>Object.fromEntries([...new FormData(f)].map(([k,v])=>[k,String(v).trim()||null]));
 async function save(form,arg){
  const b=form.querySelector('[type=submit]');if(b.disabled)return;
  b.disabled=true;
  try{await api(arg);setDirty(false);toast('Saved in Sales Pro');await load()}
  catch(e){b.disabled=false;toast(e.message,true)}
 }
 function edit(d={}){
  const req=id(),newDeal=!d.id;
  const field=(title,k)=>input(title,k,d[k],'date');
  const terms=(title,k)=>input(title,k,d[k]||'','text','maxlength="1400"');
  const area=root.querySelector('#money-editor');area.hidden=false;
  area.innerHTML=panel(d.id?d.title:'Add a deal',d.company||d.title||'Use a recorded company or start from a review enquiry.',`
   <form class="stack" id="deal-form">
   ${newDeal&&!d.inquiry?`<label>Find a company by name or company number<input id="sales-search" type="search" autocomplete="off"></label><label>Company<select name="firm" required><option value="">Type at least two characters above</option></select></label>`:''}
   <div class="grid">${input('Deal title','title',d.title,'text','maxlength="140" required')}
   ${label('Owner',`<select name="owner">${options(['Sam','Neil'],d.owner||'Sam')}</select>`)}
   ${label('Stage',`<select name="stage">${options(d.stage==='Won'?['Won']:['Discovery','Review booked','Review held','Proposal','Won','Deferred','Lost'],d.stage)}</select>`)}
   ${field('Review held on','review_date') }
   ${amount('One-off fees (£)','value_gbp',d.value_gbp??0,'required')}
   ${amount('Monthly support (£)','monthly_gbp',d.monthly_gbp??0,'required')}
   ${amount('Expected direct project cost (£)','direct_gbp',d.direct_gbp)}
   ${input('Delivery days','days',d.days,'number','min="0" step="0.1"')}
   ${input('Estimated probability (%)','probability',d.probability,'number','min="0" max="100" step="1"')}
   ${field('Expected decision','expected')}
   ${terms('Next action','next_action') }${field('Next action due','next_due')}
   ${terms('Measured problem or baseline','baseline') }${terms('Measured outcome','result')}
   ${field('Decision made','decided') }${terms('Reason if lost or deferred','outcome')}
   ${terms('Signed scope or contract reference','signed_scope') }${field('Start date','start_on') }${field('Last support date, if agreed','end_on')}
   </div>
   <p class="muted">Open deals need a next step, due date, probability and expected decision. Wins require a signed scope, decision date, start date and fee. Enter the reason for a loss or deferral. A signed deal cannot be reopened here.</p>
   <div class="row"><button type="submit" class="primary">Save deal</button><button type="button" data-back>Cancel</button></div></form>`);
  const form=area.querySelector('form'),q=area.querySelector('#sales-search');
  if(q){let seq=0,timer;q.oninput=()=>{const token=++seq,s=form.elements.firm;s.innerHTML='<option value="">Select a company</option>';clearTimeout(timer);if(q.value.trim().length<2)return;
   timer=setTimeout(async()=>{try{const rows=await api({op:'find',q:q.value});if(seq!==token)return;for(const r of rows)s.add(new Option(r.legal_name+' · '+(r.company_number||'unregistered'),r.id));if(!rows.length)s.options[0].text='No matches'}catch(e){toast(e.message,true)}},280)}}
  form.onsubmit=e=>{e.preventDefault();const v=formdata(form);if(v.stage==='Won'&&!confirm('Confirm the signed scope, value and start date. This does not issue an invoice.'))return;save(form,{...v,op:'save',id:d.id,revision:d.revision,inquiry:d.inquiry,request_id:req})};
  back(area);
 }
 function back(area){
  active=area;area.scrollIntoView({block:'start'});area.querySelector('[data-back]').onclick=()=>{setDirty(false);active=null;area.innerHTML='';area.hidden=true};
 }
 function detail(d){
  const area=root.querySelector('#money-editor'),rows=entries.filter(e=>e.deal===d.id), invoices=rows.filter(e=>e.kind==='Invoice').map(i=>({...i,balance:Number((Number(i.amount)-sum(rows.filter(x=>x.invoice===i.id),'amount')).toFixed(2))}));
  const available=invoices.filter(x=>x.balance>0);
  area.hidden=false;
  area.innerHTML=panel(d.title,d.company+' · '+d.owner+' · '+d.stage,`<div class="row"><button data-edit>Edit deal</button>${["Lost","Deferred"].includes(d.stage)?"":`<button type="button" data-commercial-deal="${esc(d.id)}">Scope, billing &amp; delivery</button>`}<button data-back>Close</button></div>
   <p>${esc(d.signed_scope||d.next_action||d.outcome||'No notes')} · ${esc(d.source)} · ${esc(d.web_source||'')} ${esc(d.landing_page||'')}</p>
   <p>Expected project margin ${d.direct_gbp==null?'unknown':cash(d.value_gbp-d.direct_gbp)} · ${esc(d.days??'Unknown')} delivery days · Stage age ${days(day,d.stage_changed)} days</p>
   <p>Earned ${cash(d.earned)} · Cost ${cash(d.cost)} · Gross profit ${cash(d.gross)} · Due ${cash(d.outstanding)} · Overdue ${cash(d.overdue)}</p>
   ${rows.map(r=>`<div class="ops-item"><div>${esc(r.posted)} · ${esc(r.kind)} · ${esc(r.ref)}<div class="muted">${r.kind==='Invoice'?'Due '+esc(r.due)+' · '+cash(invoices.find(i=>i.id===r.id).balance)+' left':r.kind==='Receipt'?'Against '+esc(invoices.find(i=>i.id===r.invoice)?.ref):''}</div></div><b>${cash(r.amount)}</b></div>`).join('')}
   ${d.stage==='Won'?`<form id="entry-form" class="stack"><h3>Record a financial event</h3>
    <div class="grid"><label>Entry<select name="kind">${options(['Invoice','Receipt','Cost','Earned'],'Invoice')}</select></label>
    ${input('Unique reference','ref','','text','required maxlength="100"')}
    ${input('Amount (£)','amount','','number','min="0.01" step="0.01" required')}
    ${input('Transaction date','posted',day,'date','max="'+day+'" required')}
    ${input('Invoice due date','due','','date','required')}
    <label hidden>Apply payment to<select disabled required name="invoice"><option value="">Select open invoice</option>${available.map(a=>`<option value="${esc(a.id)}">${esc(a.ref)} · ${cash(a.balance)}</option>`).join('')}</select></label></div>
    <p class="muted">Record individual payments only. Earned means revenue recognised in your accounts. Entries stay in history. Nothing is charged or sent.</p><div><button type="submit" class="primary">Record entry</button></div></form>`:''}
   <details><summary>History</summary>${view.history.filter(e=>e.deal===d.id).map(e=>`<p>${when(e.at_time)} · ${esc(e.actor)} · ${esc(e.event)}</p>`).join('')}</details>`);
  area.querySelector('[data-edit]').onclick=()=>edit(d);back(area);
  const f=area.querySelector('form');if(!f)return;
  const req=id();f.elements.kind.onchange=()=>{for(const [field,kind] of [['invoice','Receipt'],['due','Invoice']]){const v=f.elements[field];v.disabled=f.elements.kind.value!==kind;v.parentElement.hidden=v.disabled}};
  f.onsubmit=e=>{e.preventDefault();const v=formdata(f);if(confirm('Record '+cash(v.amount)+' as '+v.kind+' on '+d.title+'?'))save(f,{...v,id:d.id,op:'post',request_id:req})};
 }
 async function load(){
  view=await api({op:'list'});all=view.deals;entries=view.entries;day=view.today;month=day.slice(0,7);active=null;
  const open=all.filter(d=>!['Won','Deferred','Lost'].includes(d.stage)),m=entries.filter(e=>e.posted.startsWith(month)),forecast=open.filter(d=>d.expected?.startsWith(month)),won=all.filter(d=>d.stage==='Won'),due=all.filter(d=>Number(d.overdue)>0),total=k=>sum(m.filter(e=>e.kind===k),'amount');
  const sources=[...new Set(all.map(d=>d.landing_page||d.web_source||d.source))];
  root.innerHTML=`<div class="row ops-between"><div class="eyebrow">Management figures · GBP · ${esc(month)}</div><div class="row"><button data-nav="money">Refresh</button><button class="primary" id="add-deal">New deal</button></div></div>
   <div class="ops-stats">${stat('Signed this month',cash(view.monthly.signed),view.monthly.approved+' wins · one-off fees') }${stat('Expected this month',cash(sum(forecast,'weighted')),'Open · weighted by probability')}
    ${stat('Monthly support',cash(view.monthly.recurring),'Active contracts') }${stat('Cash received',cash(total('Receipt')),'This month')}</div>
   <div class="ops-stats">${stat('Invoiced',cash(total('Invoice')),'This month')}${stat('Outstanding',cash(sum(all,'outstanding')),cash(sum(due,'overdue'))+' overdue') }${stat('Revenue earned',cash(total('Earned')),'This month') }${stat('Gross profit',cash(total('Earned')-total('Cost')),'Earned less recorded costs')}</div>
   <div class="muted">Open projects ${cash(sum(open,'value_gbp'))} · ${open.filter(d=>d.weighted==null||!d.expected).length} missing a forecast · ${sum(won.filter(d=>d.start_on?.startsWith(month)),'days').toFixed(1)} delivery days on wins starting this month. Estimates depend on recorded inputs.</div>
   <div id="money-editor" hidden></div>
   ${panel('Pipeline','Select a deal to update it or add invoices, individual receipts, earned revenue and costs.',`<div class="row"><select id="stage-filter" aria-label="Filter by stage">${options(['All stages','Discovery','Review booked','Review held','Proposal','Won','Lost','Deferred'],'All stages')}</select><span class="muted">${open.filter(d=>!d.next_due||d.next_due<day).length} active next actions missing or overdue</span></div>
   ${all.map((d,i)=>`<div class="ops-item" data-stage-row="${esc(d.stage)}"><div><b>${esc(d.title)}</b><p>${esc(d.company)} · ${esc(d.stage)} · ${esc(d.owner)} · ${cash(d.value_gbp)}</p><p class="muted">${esc(d.next_action||d.outcome)} ${esc(d.next_due)} ${Number(d.overdue)>0?' · '+cash(d.overdue)+' overdue since '+esc(d.oldest):''}</p></div><button data-deal="${i}">View deal</button></div>`).join('')||'<div class="empty">No deals recorded yet. Start from a company or a website review.</div>'}`)}
   ${panel('Results by source','All time · landing page where provided',sources.map(s=>{const items=all.filter(d=>(d.landing_page||d.web_source||d.source)===s);const wins=items.filter(i=>i.stage==='Won');return `<div class="ops-item"><div><b>${esc(s)}</b><p>${items.length} deals · ${items.filter(i=>i.review_date).length} reviews held · ${wins.length} wins</p></div><span>${cash(sum(wins,'value_gbp'))} signed · ${cash(sum(items,'gross'))} gross profit</span></div>`}).join('')||'<p>Results appear when a deal is recorded.</p>')}`;
  const guard=fn=>{if(active&&active.isConnected&&!confirm('Close this deal panel and discard unsaved changes?'))return;setDirty(false);fn()};
  root.querySelector('#add-deal').onclick=()=>guard(()=>edit());
  root.querySelectorAll('[data-deal]').forEach(b=>b.onclick=()=>guard(()=>detail(all[Number(b.dataset.deal)])));
  root.querySelector('#stage-filter').onchange=e=>root.querySelectorAll('[data-stage-row]').forEach(r=>r.hidden=e.target.value!=='All stages'&&r.dataset.stageRow!==e.target.value);
 }
 await load();
 if(link?.inquiry){const row=all.find(d=>d.inquiry===link.inquiry);if(row)detail(row);else edit(link)}
}
