import {matchPayments,printDocument} from './documents.js?v=run1';
import {rehearsal} from './rehearsal.js?v=run1';

const gbp=n=>Number(n).toLocaleString('en-GB',{style:'currency',currency:'GBP'});
const when=s=>s?new Date(s).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'Europe/London'}):'Unscheduled';
const penny=n=>Math.round(Number(n)*100);
const fmt=n=>(n/100).toFixed(2);
const id=()=>crypto.randomUUID();
const active=i=>['Open','Pending','Review'].includes(i.link?.state);
const fields={supplier:'Supplier legal name, business address and contact details',customer:'Customer legal name and billing address',scope:'Agreed scope and deliverables',delivery:'Delivery dates and responsibilities',measure:'Baseline and success measure',criteria:'Acceptance criteria',exclusions:'Exclusions and change process',billing:'Billing dates, deposit and payment arrangements',terms:'Reviewed contractual terms and conditions'};
export function billingOptions(p,invoices,day){
 const billed=invoices.reduce((v,i)=>v+(i.detail?.category==='Support'?0:penny(i.amount)),0);
 const remainder=penny(p.fee)-billed, kinds=[];
 if(!billed&&p.deposit>0)kinds.push({kind:'Deposit',amount:fmt(penny(p.deposit))});
 else if(remainder>0)kinds.push({kind:'Project',amount:fmt(remainder)});
 if(p.monthly>0&&day>=p.starts)kinds.push({kind:'Support',amount:fmt(penny(p.monthly))});
 return kinds;
}
export function priority(a,today){
 if(a.issues)return [0,'Reconcile card activity'];
 if(a.overdue>0)return [1,gbp(a.overdue)+' overdue'];
 if(a.due&&a.due<=today)return [2,'Delivery task due · '+when(a.due)];
 if(a.state==='Signed'&&!a.invoiced)return [3,'Check billing date'];
 if(a.state==='Draft')return [4,'Review scope'];
 if(a.state==='Approved')return [5,a.valid<today?'Offer expired':'Awaiting acceptance'];
 return [6,a.state==='Signed'?'Review · '+when(a.renewal):'Prepare scope'];
}
export function commercial({root,db,esc,notify,initial}){
 const life=new AbortController(),opts={signal:life.signal};
 let list,a,detail,p,busy=false,changed=false,connect={},demo,matched=[],epoch=0;
 const live=()=>root.isConnected&&!life.signal.aborted;
 const msg=(s,bad=false)=>{if(live())notify(s,bad)};
 const $=sel=>root.querySelector(sel);
 const cash=n=>esc(gbp(n));
 const btn=(key,title,val='',primary=false)=>`<button type="button" class="btn ${primary?'primary':''}" data-co="${key}" data-value="${esc(val)}">${esc(title)}</button>`;
 const nav=(k,label)=>`<button type="button" data-nav="${k}">${label}</button>`;
 const input=(k,label,type='text',value='',attr='')=>`<label>${esc(label)}<input required autocomplete="off" name="${k}" type="${type}" value="${esc(value??'')}" ${attr}></label>`;
 const date=(k,label,value='',attr='')=>input(k,label,'date',value,attr);
 const money=(k,label,value='',min=0)=>input(k,label,'number',value,'min="'+min+'" step="0.01"');
 const note=(k,label,max=1400,value='',rows=3)=>`<label>${esc(label)}<textarea name="${k}" rows="${rows}" required minlength="5" maxlength="${max}" spellcheck="false" autocomplete="off">${esc(value)}</textarea></label>`;
 const check=(k,label)=>`<label class="v-check"><input type="checkbox" name="${k}" required>${esc(label)}</label>`;
 const select=(k,label,values,current)=>`<label>${label}<select name="${k}" required>${values.map(v=>`<option ${v===current?'selected':''}>${esc(v)}</option>`).join('')}</select></label>`;
 const form=(cmd,content,label,item='',consent='I have checked these details and the supporting evidence.')=>`<form class="stack" data-commercial="${cmd}" data-item="${esc(item)}">${content}${check('confirmed',consent)}<div><button type="submit" class="primary">${esc(label)}</button></div></form>`;
 const box=(title,body,open=false)=>`<details class="cv-card" ${open?'open':''}><summary>${esc(title)}</summary><div class="stack">${body}</div></details>`;
 const stat=(k,v)=>`<div class="ops-stat"><strong>${esc(v)}</strong><span>${esc(k)}</span></div>`;
 const packRef=()=>p.id.replaceAll('-','').slice(0,12).toUpperCase()+' · v'+p.version;
 const rpc=async arg=>{
   const {data,error}=await db.rpc('aurel_commercial',{arg});
   if(!live()||error||!data){
    const reason=String(error?.message||'');
    const clean=/^(Check |Use the existing|Confirm |Record the baseline|Review |Enter actual|Receipt reference|Company unavailable|Deal changed|Reconcile hosted|Document changed|Evidence is required)/.test(reason);
    throw Error(clean?reason.slice(0,145):'Could not verify this operation. Check dates, duplicate entries and access. Refresh before retrying.');
   }
   return data;
 };
 const provider=async body=>{
  const {data,error}=await db.functions.invoke('aurel-commerce',{body});
  if(error||!data)throw Error('Provider unavailable. Check configuration and existing checkout records before trying again.');
  return data;
 };
 let saving=false;
 const dirty=()=>!!(changed||demo?.dirty?.()||saving);
 const leave=()=>!busy&&(!dirty()||window.confirm('Leave the current view and discard unsaved edits?'));
 const clear=()=>{demo?.stop?.();demo=null;matched=[];changed=false};
 const stop=()=>{if(life.signal.aborted)return;life.abort();clear();list=a=detail=p=null;root.replaceChildren()};
 async function load(key){
  const tag=++epoch;clear();busy=true;
  root.innerHTML='<section class="panel" role="status">Checking agreements and balances…</section>';
  try{
   list=await rpc({cmd:'list'});
   if(!live()||tag!==epoch)return;
   a=list.accounts.find(r=>r.id===key);p=detail=null;
   if(a){
    detail=await rpc({cmd:'detail',deal:a.id});
    if(!live()||tag!==epoch)return;
    if(detail.id!==a.id||detail.revision!==a.revision)throw Error('Deal changed');
    p=detail.pack;
    render();
   }else{
    if(key)msg('No matching open deal. Check Finance.',true);
    home();
   }
   root.scrollIntoView?.({block:'start'});
  }catch{
   if(live()&&tag===epoch){a=list=detail=p=null;root.innerHTML='<div class="panel stack" role="alert">Unable to confirm access or the latest figures.'+btn('home','Retry')+'</div>'}
  }finally{if(tag===epoch)busy=false}
 }
 function connections(){
  return `<p class="muted" data-connect>Bank transfer matching available · ${connect.card?'Hosted card checkout configured':'Card checkout off or unconfirmed'} · ${connect.sign?'DocuSign event checks configured':'DocuSign event checks off or unconfirmed'}</p>`;
 }
 function proposalToDeal(w){
  const found=list.accounts.find(d=>d.firm===w.firm&&!['Won','Lost','Deferred'].includes(d.stage));
  if(found)return `<div class="ops-item"><div><b>${esc(w.company)}</b><p>Approved note · ${when(w.created)}</p></div>${btn('open','Open existing deal',found.id)}</div>`;
  return box(w.company+' · '+when(w.created),form('new',`<p>The company owner stays ${esc(w.owner)}. Enter an evidence-based forecast. This creates a Discovery record.</p>
   ${input('title','Deal title','text','','minlength="3" maxlength="140"')}
   <div class="grid">${money('fee','Project fee (£)')}${money('monthly','Monthly support (£)',0)}${input('probability','Probability (%)','number','','min="0" max="100" step="1"')}${date('expected','Decision expected')}${input('next','Next action','text','','minlength="5" maxlength="400"')}${date('due','Next action due')}</div>`,'Create internal deal',w.firm));
 }
 function home(){
  const accounts=[...list.accounts].sort((x,y)=>priority(x,list.today)[0]-priority(y,list.today)[0]);
  const total=k=>accounts.reduce((n,d)=>n+penny(d[k]||0),0)/100;
  root.innerHTML=`<section class="cv-start stack"><div class="row ops-between"><div><div class="eyebrow">Director · commercial operations</div><h2>From proposal to payment</h2></div>${btn('home','Refresh')}</div>
  <p>Confirm the scope, record the signed agreement and follow each invoice through to settlement. Nothing here sends an email or releases a campaign.</p>
  <div class="cv-metrics">${[[accounts.filter(x=>x.state==='Signed').length,'Signed projects'],[gbp(total('outstanding')),'Outstanding'],[gbp(total('overdue')),'Overdue'],[accounts.filter(x=>x.due&&x.due<=list.today).length,'Projects with actions due']].map(([x,y])=>`<div><strong>${esc(x)}</strong>${y}</div>`).join('')}</div></section>
  <section class="panel stack v-review"><div class="row ops-between"><h2>Deals and delivery</h2><div class="row">${nav('money','Add or edit a deal')}${nav('delivery','Delivery reviews')}</div></div>${connections()}
   ${accounts.map(r=>`<button type="button" class="cv-firm" data-co="open" data-value="${esc(r.id)}"><span><b>${esc(r.company)} · ${esc(r.title)}</b><small>${esc(r.owner)} · ${esc(r.stage)} · ${cash(r.fee)} project · ${cash(r.monthly)} monthly</small></span><span class="cv-tag">${esc(priority(r,list.today)[1])} ›</span></button>`).join('')||'<p>Start in Finance with a genuine opportunity, or use an approved proposal from Conversations. You can practise below without creating records.</p>'}
  </section>
  <section class="panel stack v-review"><div class="row ops-between"><h3>Approved conversation proposals</h3>${nav('conversations','Open conversations')}</div>
  ${list.proposals.map(proposalToDeal).join('')||'<p>Approved proposals will appear here for as long as the source notes are available.</p>'}</section>
  <section class="panel stack v-review"><div data-rehearsal></div></section>`;
  demo=rehearsal({root:$('[data-rehearsal]'),esc,notify:msg});
 }
 function prepare(){
  if(!(Number(a.fee)+Number(a.monthly)>0))return '<p>Set the fees for this opportunity in Finance first.</p>';
  const sources=list.proposals.filter(w=>w.firm===a.firm);
  return `<h3>Prepare proposal and agreement</h3>
   <p>Check every field before approval. Both documents use the same version. Enter the contracting parties’ full details and terms reviewed for this engagement. Only put client-facing material here.</p>
   ${sources.length?`<div class="cv-focus stack"><b>Internal reference only</b><p>Open a reviewed source to check the facts. Write the agreed scope separately.</p><div class="row">${sources.map(w=>btn('source','Review '+when(w.created),w.id)).join('')}</div><p class="ops-text" data-source></p></div>`:''}
   ${form('prepare',`<div class="grid">${money('deposit','Deposit included in project fee (£)',0)}${date('valid','Offer valid until','','min="'+list.today+'"')}</div>
   ${Object.entries(fields).map(([k,t])=>note(k,t,['scope','terms'].includes(k)?5500:1400,'',k==='terms'?6:3)).join('')}`,'Save version for review')}`;
 }
 function agreement(){
  const info=`<div class="row ops-between"><h3>${esc(p.state)} · ${esc(packRef())}</h3><small>Offer valid until ${when(p.valid_until)}</small></div>
   <div class="row">${btn('print','Print proposal','Proposal')}${btn('print','Print agreement','Agreement')}</div>
   <p>Print to paper or save as PDF. For electronic signatures, use the reviewed agreement with your signing service and retain the original.</p>
   ${box('Check this version',Object.entries(fields).map(([k,t])=>`<div><b>${esc(t)}</b><p class="ops-text">${esc(p.terms[k])}</p></div>`).join('')+`<b>${cash(p.fee)} project · ${cash(p.deposit)} deposit included · ${cash(p.monthly)} monthly</b>`,p.state==='Draft')}`;
  if(p.state==='Signed')return info+`<p>Signed ${when(p.accepted)} · Starts ${when(p.starts)} · Review ${when(p.renewal)}</p><p class="muted">Evidence · ${esc(p.signature)}</p>`;
  const withdraw=btn('withdraw','Withdraw version');
  if(p.state==='Draft')return info+'<div class="row">'+(p.valid_until>=list.today?btn('approve','Approve internally','',true):'<b>Offer expired</b>')+withdraw+'</div>';
  return info+`<div class="row">${withdraw}</div>${connections()}
   ${p.envelope?`<p>DocuSign · ${esc(p.envelope)} · ${p.completed?'Completion received. Verify the signed copy.':'No completion event recorded. Verify against the signed original.'}</p>`:box('Link an existing DocuSign envelope',form('envelope',input('envelope','Envelope ID','text','','maxlength="36"'),'Link envelope','','This is the envelope for the approved version. No signature request will be sent.'))}
   ${box('Record signed acceptance',form('accept',`<p>Verify the signer, their authority, dates, amount and version against the completed original. Acceptance records the win and creates six delivery actions.</p>
     ${note('proof','Signed document reference and evidence of acceptance',360)}
     <div class="grid">${date('accepted','Signed on',a.decided,'max="'+[list.today,p.valid_until].sort()[0]+'"')}${date('starts','Delivery starts',a.start)}${date('renewal','Next client or renewal review')}</div>`,'Confirm signed agreement','','I checked the signed original and authority. Record this as won. No payment is assumed.'),true)}`;
 }
 function delivery(){
  const steps=detail.steps, hours=steps.reduce((s,t)=>s+Number(t.hours||0),0);
  const who=lead=>select('lead','Responsible partner',['Sam','Neil'],lead);
  return `<section class="panel stack v-review"><div class="row ops-between"><h2>Delivery and retention</h2>${nav('delivery','Partner submissions')}</div>
    <p>Review ${when(p.renewal)} · ${steps.filter(t=>t.status==='Open').length} open · ${esc(hours.toFixed(2))} hours recorded</p>
    <p>Earned ${cash(a.earned)} · Recorded cost ${cash(a.cost)} · Gross contribution ${cash(a.earned-a.cost)}. Post costs and earned revenue separately in Finance.</p>
    ${[...steps].sort((x,y)=>Number(x.status!=='Open')-Number(y.status!=='Open')||x.due.localeCompare(y.due)).map(t=>box(t.step+' · '+t.lead+' · '+when(t.due)+' · '+t.status,
    t.waiting?'<p>A submission is waiting. Approve or return it before editing this task.</p>'+nav('delivery','Review submission'):t.status!=='Open'?`<p>${esc(t.evidence)} · ${esc(t.hours)} hours</p>`:
    form('step',`<div class="grid">${who(t.lead)}${date('due','Due date',t.due)}</div><input type="hidden" name="status" value="Open">`,'Update assignment',t.id)+
    form('step',`${select('status','Outcome',[2,4].includes(t.position)?['Complete']:['Complete','Skipped'])}${note('evidence','Evidence or reason, including the agreed measure where applicable',1100)}${money('hours','Actual hours spent')}`,'Record outcome',t.id,'I checked the evidence. No permission for publication or referral is inferred.'))).join('')}
    ${box('Add a milestone or renewal action',form('milestone',input('step','What is due?','text','','minlength="5" maxlength="240"')+who(a.owner)+date('due','Due date'),'Add action'))}</section>`;
 }
 function invoice(i){
  const balance=penny(i.amount)-penny(i.paid);
  const warning=i.link?`<p class="warn">Card checkout · ${esc(i.link.state)} ${esc(i.link.issue||'')}${i.link.state==='Pending'?' · Check the provider before retrying.':''}</p>`:'';
  return box(i.ref+' · '+(i.detail?.category||'Finance')+' · '+(balance>0?gbp(balance/100)+' due '+when(i.due):'Settled'),
    `<p>Invoiced ${cash(i.amount)} · Received ${cash(i.paid)}</p>${warning}
    <div class="row">${i.detail?btn('invoice','Print invoice',i.id):''}${i.detail&&balance>0&&connect.card&&i.link?.state!=='Review'?btn('checkout',i.link?.state==='Open'?'Show checkout link':'Prepare secure checkout',i.id):''}</div>
    <div data-link="${esc(i.id)}"></div>
    ${balance>0&&!active(i)?form('receipt',`<div class="grid">${input('reference','Unique bank transaction ID','text','','maxlength="85"')}${date('posted','Received on',list.today,'max="'+list.today+'"')}${money('amount','Amount received (£)',fmt(balance),0.01)}</div>`,'Record payment',i.id,'I verified the bank entry and invoice allocation. This payment has cleared.'):''}`,i.link?.state==='Review');
 }
 function billing(){
  const {invoices}=detail,options=billingOptions(p,invoices,list.today);
  return `<section class="panel stack v-review"><div class="row ops-between"><h2>Invoices and payments</h2>${nav('money','Finance ledger')}</div>
   <div class="ops-stats">${stat('Invoiced',gbp(a.invoiced))}${stat('Received',gbp(a.received))}${stat('Outstanding',gbp(a.outstanding))}${stat('Overdue',gbp(a.overdue))}</div>
   ${connections()}${invoices.map(invoice).join('')}
   ${options.length?box('Prepare an invoice',form('invoice',`<p>This posts the invoice to Finance today. Check the original scope and billing terms. The amount below is the unbilled fee for the selected category.</p>
    <div class="grid">${select('category','Invoice type',options.map(o=>o.kind))}${money('amount','Invoice amount (£)',options[0].amount,.01)}${date('supplied','Supply date','','min="'+p.accepted+'" max="'+list.today+'"')}${date('due','Payment due','','min="'+list.today+'"')}</div>
    ${note('description','Services or billing period',650)}${note('instructions','Verified payment instructions',500)}
    ${check('nonvat','I confirmed Aurel is not VAT registered for this supply. This tool supports non-VAT billing only.')}`,'Post invoice','','I verified the parties, supply, amount and due date. This posts a permanent ledger entry.'),!invoices.length):''}
   ${invoices.some(i=>i.detail&&!i.link&&penny(i.amount)>penny(i.paid))?box('Match a bank CSV locally',`<p>Use only cleared incoming GBP entries. Supply the columns Date,Reference,Amount,Transaction ID in that order. Each reference must match the full invoice number. Only confirmed matches are saved.</p><input type="file" data-csv accept=".csv,text/csv"><div class="stack" data-matches></div>`):''}</section>`;
 }
 function render(){
  root.innerHTML=`<section class="panel stack"><div class="row ops-between">${btn('home','‹ All deals')}${btn('refresh','Refresh')}</div>
   <div><div class="eyebrow">${esc(a.owner)} · ${esc(a.stage)}</div><h2>${esc(a.company)}</h2>
    <p>${esc(a.title)} · ${cash(a.fee)} project · ${cash(a.monthly)} monthly</p></div>
   <div class="row">${nav('money','Finance')}${a.firm?`<button data-talk-firm="${esc(a.firm)}">Conversations</button>`:''}</div></section>
   <section class="panel stack v-review">${p?agreement():prepare()}</section>
   ${p?.state==='Signed'?billing()+delivery():''}
   ${detail.history.length?box('Activity log',detail.history.map(e=>`<p>${when(e.date)} · v${esc(e.version)} · ${esc(e.actor)} · ${esc(e.kind)}</p>`).join('')):''}`;
 }
 function request(cmd,extra={}){
  return {cmd,deal:a?.id,revision:a?.revision,pack:p?.id,version:p?.revision,confirmed:true,...extra};
 }
 async function save(arg){
  const inputs=[...root.querySelectorAll('form[data-commercial] :is(input,select,textarea,button):enabled')];
  saving=true;for(const el of inputs)el.disabled=true;
  let r;
  try{r=await rpc(arg)}finally{saving=false;if(live())for(const el of inputs)el.disabled=false}
  if(!r.ok&&!r.id)throw Error('Save unconfirmed. Refresh before trying again.');
  msg('Saved in Sales Pro. Nothing was sent.');
  await load(r.deal||r.id);
 }
 async function run(fn){
  if(!live()||busy)return;
  busy=true;
  try{await fn()}catch(e){msg(e.message||'Check the current record and try again.',true)}
  finally{busy=false}
 }
 root.addEventListener('click',e=>{
   const b=e.target.closest('[data-co]');if(!b||busy)return;
   const key=b.dataset.co,v=b.dataset.value;
   if(['open','home','refresh'].includes(key)){if(leave())void load(key==='home'?null:key==='open'?v:a.id);return}
   if(key==='print'||key==='invoice'){
    try{if(!printDocument(key==='print'?v:'Invoice',p,key==='print'?null:detail.invoices.find(i=>i.id===v)))msg('Allow this page to open the print preview.',true)}catch(e){msg(e.message,true)}
    return;
   }
   if(['approve','withdraw'].includes(key)){
    if(!leave())return;
    if(window.confirm(key==='approve'?'Have you checked both documents, the price, dates and terms for internal approval?':'Withdraw this version? Any external signature request must be handled separately.'))void run(()=>save(request(key)));return;
   }
   if(key==='source')void run(async()=>{
     const data=await rpc({cmd:'source',item:v,firm:a.firm});
     if(data.firm===a.firm&&data.id===v)$('[data-source]').textContent=data.content;
   });
   if(key==='postBatch'){
    if(!matched.length||matched.length>100||!leave())return;
    const rows=matched.map(m=>({...m,ref:detail.invoices.find(i=>i.id===m.invoice).ref}));
    const total=rows.reduce((n,r)=>n+penny(r.amount),0);
    if(window.confirm('Post all '+rows.length+' checked bank receipts totalling '+gbp(total/100)+'? Confirm each is a cleared customer payment for this deal.'))void run(()=>save(request('bank',{rows})));
    return;
   }
   if(key==='postMatch'){
    if(!leave())return;
    const m=matched[Number(v)];
    if(m&&window.confirm('Record the verified cleared bank entry '+m.reference+' for '+gbp(m.amount)+'?'))void run(()=>save(request('receipt',{...m,item:id()})));
   }
   if(key==='checkout'&&connect.card&&window.confirm('Create or retrieve a live payment link for this outstanding amount? The link stays private here. Fees can apply if used.')){
    void run(async()=>{
      const {url}=await provider({cmd:'checkout',invoice:v,confirmed:true});
      if(!live())return;
      const u=new URL(url);
      if(u.origin!=='https://checkout.stripe.com'||u.username||u.password||!u.pathname.startsWith('/c/pay/'))throw Error('Check the hosted checkout.');
      const area=$('[data-link="'+v+'"]');
      area.innerHTML='<label>Private checkout URL<input type="text" readonly autocomplete="off"></label><p>Handle as sensitive. Do not record a receipt while checkout is pending. Refresh to see the current status.</p>';
      area.querySelector('input').value=u.href;
      b.disabled=true;
      const form=b.closest('details')?.querySelector('form');
      if(form)form.hidden=true;
    });
   }
 },opts);
 root.addEventListener('input',e=>{
   const f=e.target.closest('form[data-commercial]');if(!f)return;
   changed=true;f.dataset.edited='true';
   if(e.target.name!=='confirmed')f.elements.namedItem('confirmed').checked=false;
   if(e.target.name==='category'){
    const o=billingOptions(p,detail.invoices,list.today).find(o=>o.kind===e.target.value);
    if(o)f.elements.namedItem('amount').value=o.amount;
   }
 },opts);
 root.addEventListener('change',async e=>{
   if(!e.target.matches('[data-csv]')||busy)return;
   const file=e.target.files?.[0],tag=epoch,el=$('[data-matches]');
   el.replaceChildren();matched=[];
   if(!file||file.size>1024*1024){msg('Use a CSV up to 1 MiB.',true);return}
   try{
    const text=await file.text();if(!live()||epoch!==tag||e.target.files?.[0]!==file)return;
    const result=matchPayments(text,detail.invoices);
    matched=result.matches;
    el.innerHTML=(matched.length>1&&matched.length<=100?btn('postBatch','Post all verified matches','',true):'')+'<p>'+esc(result.error||matched.length+' matches · '+result.skipped+' skipped. Review each transaction before posting. The batch option posts every match together. Reload after an individual posting.')+'</p>'+matched.map((m,i)=>btn('postMatch',m.posted+' · '+m.reference+' · '+detail.invoices.find(x=>x.id===m.invoice).ref+' · '+gbp(m.amount),String(i))).join('');
   }catch{msg('Unable to read these bank rows.',true)}
 },opts);
 root.addEventListener('submit',e=>{
   const f=e.target.closest('form[data-commercial]');if(!f)return;e.preventDefault();e.stopPropagation();
   if(busy||!f.reportValidity())return;
   const cmd=f.dataset.commercial,k=f.dataset.item;
   const data=Object.fromEntries([...new FormData(f)].map(([key,val])=>[key,String(val).trim()]));
   if(data.confirmed!=='on')return;
   if([...root.querySelectorAll('[data-edited]')].some(form=>form!==f)&&!window.confirm('Other forms have unsaved changes. Saving here discards those changes. Continue?'))return;
   data.confirmed=true;
   if(cmd==='new')data.firm=k;
   if(cmd==='step'){data.item=k;data.stepVersion=detail.steps.find(t=>t.id===k)?.revision}
   else data.item=id();
   if(cmd==='invoice')data.nonvat=data.nonvat==='on';
   if(cmd==='receipt')data.invoice=k;
   if(['invoice','receipt','accept'].includes(cmd)&&!window.confirm(({invoice:'Post this invoice to Finance?',receipt:'Record this cleared payment?',accept:'Confirm this signed agreement and create onboarding tasks?'})[cmd]))return;
   void run(()=>save(request(cmd,data)));
 },opts);
 window.addEventListener('beforeunload',e=>{if(dirty()){e.preventDefault();e.returnValue=''}},opts);
 window.addEventListener('pagehide',stop,opts);
 void provider({cmd:'status'}).then(c=>{if(live()){connect=c;for(const el of root.querySelectorAll('[data-connect]'))el.outerHTML=connections();if(c.card&&p?.state==='Signed'&&!changed&&!busy)render()}}).catch(()=>{});
 void load(initial);
 return {stop,dirty};
}
