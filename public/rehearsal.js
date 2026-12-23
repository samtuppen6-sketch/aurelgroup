// Fictional records only. No database, external resources, provider client or local storage.
import {printable,matchPayments} from './documents.js?v=run1';

const stages=['Figures','Proposal','Agreement','Deposit','Match','Delivery'];
const gbp=pence=>new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(pence/100);
const ref='DEMO-VOID-001';
const stamp=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/London'}).format(new Date());
const plus=(s,n)=>new Date(Date.parse(s)+n*86400000).toISOString().slice(0,10);
const uid=k=>'00000000-0000-4000-8000-00000000000'+k;
function whole(raw,min,max){
 if(!/^\d{1,7}$/.test(String(raw))||Number(raw)<min||Number(raw)>max)throw Error('Enter a whole number within each illustrated range.');
 return Number(raw);
}
export function scenario({fee,percent,days,rate,extras}){
 const price=whole(fee,1,1000000)*100,pct=whole(percent,1,100),planned=whole(days,1,365),
  daily=whole(rate,1,10000)*100,expense=whole(extras,0,1000000)*100;
 const deposit=price*pct/100,posted=stamp();
 const terms={supplier:'DEMO · Fictional supplier',customer:'DEMO · Example Trade Workshop',
  scope:'Review how ten completed jobs reach the invoicing team. Identify and test one handover change.',
  delivery:planned+' delivery days in this example. The fictional customer provides anonymised job records.',
  measure:'Compare median days from job completion to invoice for the sample and the next ten jobs.',
  criteria:'Review the test results together and record acceptance of the revised handover checklist.',
  exclusions:'System migration, software subscriptions and ongoing support are outside this example.',
  billing:pct+'% deposit and the remaining project fee after acceptance. No payment is requested.',
  terms:'Training example only. No real parties, agreement, signature or payment details.'};
 const pack={id:uid(1),deal:uid(2),version:1,title:'DEMO · Job handover review',state:'Approved',fee:price/100,
  deposit:deposit/100,monthly:0,valid_until:plus(posted,30),terms};
 const invoice={id:uid(3),deal:pack.deal,kind:'Invoice',ref,posted,due:plus(posted,14),amount:deposit/100,paid:0,link:null,
   detail:{entry:uid(3),pack:pack.id,reference:ref,category:'Deposit',description:'DEMO · Simulated deposit only',
    supplier:terms.supplier,customer:terms.customer,supplied:posted,instructions:'VOID · Do not pay. This document has no bank details.'}};
 return {pack,invoice,price,deposit,planned,daily,expense};
}
export function marginExample(s,actualDays){
 const cost=whole(actualDays,1,365)*s.daily+s.expense;
 const profit=s.price-cost;
 return {cost,profit,percent:(100*profit/s.price).toFixed(1)};
}
export function demoDocument(kind,s){
 const record=kind==='Invoice'?{...s.pack,state:'Signed',accepted:s.invoice.posted,starts:s.invoice.posted}:s.pack;
 const html=printable(kind,record,kind==='Invoice'?s.invoice:null);
 const warning='DEMO · VOID · DO NOT SIGN OR PAY';
 return html.replace('<title>','<title>DEMO · VOID · ').replace('<main>','<main><div class="warn">'+warning+'</div>')
  .replace('<footer>','<div class="warn">'+warning+'</div><footer>')
  .replace('<header>','<header><strong>DEMO</strong>')
  .replace('</style>',`body:after{content:"DEMO · VOID";position:fixed;inset:0;display:grid;place-items:center;font:900 clamp(26pt,10vw,64pt) system-ui;color:rgba(137,36,25,.20);transform:rotate(-26deg);pointer-events:none;z-index:1}
   .sign{display:none}.acceptance:after{content:"DEMO · Signatures disabled"}</style>`);
}
export function sampleBank(s,mode){
 const header='Date,Reference,Amount,Transaction ID',row=[s.invoice.posted,mode==='exact'||mode==='duplicate'?ref:'DEMO-OTHER',(s.deposit/100).toFixed(2),'DEMO-TXN-01'].join(',');
 const csv=[header,row,...(mode==='duplicate'?[row]:[])].join('\n');
 return {csv,...matchPayments(csv,[s.invoice])};
}
const defaults={fee:'3000',percent:'30',days:'4',rate:'350',extras:'100'};
const field=(key,title,min,max,value)=>`<label>${title} (${min}–${max})<input type="number" data-demo-field="${key}" min="${min}" max="${max}" step="1" autocomplete="off" value="${value}"></label>`;
const btn=(cmd,label,main=false)=>`<button type="button" data-demo="${cmd}" class="${main?'primary':''}">${label}</button>`;
const confirm=title=>`<label class="row"><input type="checkbox" data-demo-field="check">${title}</label>`;
export function rehearsal({root,esc,notify}){
 const life=new AbortController(),opts={signal:life.signal};
 let s=null,step=0,values={...defaults},result=null;
 root.innerHTML='<details class="panel"><summary>Try a fictional sale · Proposal to delivery</summary><div class="stack" data-demo-stage></div></details>';
 const panel=root.querySelector('[data-demo-stage]');
 const q=k=>panel.querySelector('[data-demo-field="'+k+'"]');
 function reset(){s=result=null;step=0;values={...defaults};render()}
 function economics(){
  const el=panel.querySelector('[data-demo-results]');
  try{
   const actual=marginExample(s,q('actual').value),plan=marginExample(s,s.planned);
   el.textContent='Example delivery cost '+gbp(actual.cost)+' · Gross '+(actual.profit<0?'loss ':'profit ')+gbp(Math.abs(actual.profit))+
    ' · Margin '+actual.percent+'% against '+plan.percent+'% planned. Calculated on the full project fee. The deposit is part of that fee.';
  }catch{el.textContent='Use whole delivery days from 1 to 365.'}
 }
 function render(){
  const cards=[['fee','Example project fee in £',1,1000000],['percent','Deposit %',1,100],['days','Planned delivery days',1,365],['rate','Cost per day in £',1,10000],['extras','Other direct costs in £',0,1000000]];
  const head=`<div class="row ops-between"><span class="pill">DEMO · ${step+1} of 6 · ${stages[step]}</span>${btn('reset','Restart example')}</div>
   <p class="warn">Training only. All figures are fictional. Nothing is signed, saved, paid or sent.</p>`;
  let body='',next='',preview='';
  if(!step){
   body='<h3>Job handover review</h3><p>Try different example figures, then follow the work from proposal to delivery. Use whole pounds.</p><div class="grid">'+
    cards.map(([key,title,min,max])=>field(key,title,min,max,values[key])).join('')+'</div>';next='Preview example proposal';
  }else if(step<=3){
   const kind=stages[step]==='Deposit'?'Invoice':stages[step];preview=demoDocument(kind,s);
   body=`<p>Example fee ${gbp(s.price)} · Deposit ${gbp(s.deposit)} · Remaining project fee ${gbp(s.price-s.deposit)}</p>
    <iframe title="DEMO · ${kind} preview" sandbox="" referrerpolicy="no-referrer" style="width:100%;height:420px;background:white;border:1px solid #cadadd;border-radius:8px"></iframe>`+
    confirm(['','I checked the fictional scope and fee.','I checked the example terms and acceptance criteria. Simulate acceptance.','I checked the deposit and fictional reference.'][step]);
   next=['','Review example agreement','Preview fictional deposit','Try bank matching'][step];
  }else if(step===4){
   body=`<h3>Compare sample transactions</h3><p>Try a wrong reference or duplicate before choosing the exact match. The CSV is generated from the example only.</p>
    <div class="row">${btn('wrong','Wrong reference')}${btn('duplicate','Duplicate ID')}${btn('exact','Exact match')}</div>`;
   if(result){
    body+='<pre>'+esc(result.csv)+'</pre><p role="status">'+result.matches.length+' matched · '+result.skipped+' skipped</p>';
    if(result.matches.length===1){
     body+=confirm('I checked this example deposit against the invoice.');next='Simulate onboarding';
    }else body+='<p class="warn">No deposit matched. Check the example reference and transaction ID.</p>';
   }
  }else{
   body=`<h3>Sample onboarding and delivery</h3><p>Example deposit matched · ${gbp(s.deposit)}. Project fee still to invoice · ${gbp(s.price-s.deposit)}.</p>
    <ol><li>Confirm the client lead, scope and access.</li><li>Record completion and invoicing dates for ten jobs.</li>
    <li>Trial one handover change and measure the next ten jobs.</li><li>Review evidence, record acceptance and check the remaining fee.</li>
    <li>Review margin and any support needs. Check permission before using results.</li></ol>
    ${field('actual','Simulated delivery days',1,365,s.planned)}
    <output class="ops-capacity" role="status" data-demo-results></output>`;
  }
  panel.innerHTML=head+body+'<div class="row">'+(step?btn('back','Back'):'')+(next?btn('next',next,true):'')+'</div>';
  if(preview)panel.querySelector('iframe').srcdoc=preview;
  if(step===5)economics();
 }
 panel.addEventListener('input',e=>{if(step===5&&e.target.dataset.demoField==='actual')economics()},opts);
 panel.addEventListener('click',e=>{
  const b=e.target.closest('button[data-demo]');if(!b||life.signal.aborted)return;
  const cmd=b.dataset.demo;
  try{
   if(cmd==='reset'){reset();return}
   if(cmd==='back'&&step>0){step--;result=null;render();return}
   if(step===4&&['wrong','duplicate','exact'].includes(cmd)){result=sampleBank(s,cmd);render();return}
   if(cmd!=='next'||step>=5)return;
   if(step===0){
    const input=Object.fromEntries(Object.keys(defaults).map(k=>[k,q(k).value]));
    s=scenario(input);values=input;
   }else if(!q('check')?.checked||step===4&&result?.matches.length!==1){
    notify('Check the fictional example before continuing.',true);return;
   }
   step++;render();
  }catch(err){notify(err.message,true)}
 },opts);
 const stop=()=>{if(life.signal.aborted)return;life.abort();s=result=values=null;root.replaceChildren()};
 window.addEventListener('pagehide',stop,opts);render();
 return {dirty:()=>false,stop};
}
