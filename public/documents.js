// Local document views over the immutable commercial snapshot. No network or writes.
const uuid=/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&s>='1000-01-01'&&
  Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/London'}).format(new Date());
const requireData=ok=>{if(!ok)throw Error('The document has incomplete or inconsistent details. Refresh and review the approved record.')};
function text(v){
 requireData(typeof v==='string'&&v.trim()&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u202a-\u202e\u2066-\u2069]/.test(v));
 return v.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function date(s){
 requireData(validDate(s));
 return new Date(s).toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'long',year:'numeric'});
}
function pennies(v){
 if(typeof v!=='number'&&typeof v!=='string')return null;
 const m=/^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(String(v));
 return m?Number(m[1])*100+Number((m[2]||'').padEnd(2,'0')):null;
}
function pounds(n){
 requireData(Number.isSafeInteger(n)&&n>=0);
 return '£'+Math.floor(n/100).toLocaleString('en-GB')+'.'+String(n%100).padStart(2,'0');
}
function invoiceData(i){
 const a=pennies(i?.amount),paid=pennies(i?.paid),d=i?.detail;
 if(!i||i.kind!=='Invoice'||!uuid.test(i.id)||!d||d.entry!==i.id||
  typeof i.ref!=='string'||!i.ref.trim()||i.ref!==d.reference||!validDate(i.posted)||
  a===null||a===0||paid===null||paid>a)return null;
 return {amount:a,paid,balance:a-paid};
}
const css=`
@page{size:A4;margin:18mm 17mm}
*{box-sizing:border-box}body{font:11pt/1.5 system-ui,Arial,sans-serif;margin:0;background:#edf2f4;color:#152f40}
main{max-width:210mm;margin:20px auto;padding:17mm;background:#fff;overflow-wrap:anywhere}
header,footer,.line{display:flex;align-items:baseline;justify-content:space-between;gap:16px}
header{border-bottom:3px solid #126456;padding-bottom:12px}
.brand{font-size:15pt;font-weight:800;letter-spacing:.16em}
small,footer{font-size:9pt;color:#4a6675}
header strong{font-size:10pt;text-transform:uppercase;color:#126456}
h1{font-size:26pt;line-height:1.2;letter-spacing:-.04em;margin:26px 0 8px}
h2{font-size:13pt;line-height:1.3;margin:19px 0 4px;break-after:avoid;color:#105d53}
p,h1{white-space:pre-wrap}p{margin:0;orphans:3;widows:3}
.two{display:grid;grid-template-columns:1fr 1fr;gap:28px}
.box{border:1px solid #b8cbce;padding:14px;margin:16px 0;border-radius:7px}
.box h2{margin:0 0 10px}.line{padding:7px 0}.line+.line{border-top:1px solid #dce6e8}
.line b{text-align:right;font-variant-numeric:tabular-nums}
.total{font-size:14pt;color:#105d53;font-weight:700}
.warn{padding:10px 14px;border:2px solid #934413;color:#783210;font-weight:750;margin:18px 0}
.sign div div{padding:20px 0 5px;border-bottom:1px solid #7c919b}
footer{border-top:1px solid #9ab2b5;margin-top:30px;padding-top:11px}
header,footer,.two,.box,.line,.acceptance{break-inside:avoid}
@media print{body{background:white}main{padding:0;margin:0;max-width:none}}
@media screen and (max-width:600px){main{margin:0;padding:22px}.two{grid-template-columns:1fr;gap:6px}h1{font-size:21pt}header,footer{flex-wrap:wrap}}
`;
const paragraph=(title,body)=>'<h2>'+title+'</h2><p>'+text(body)+'</p>';
const parties=d=>'<div class="two"><div>'+paragraph('Supplier',d.supplier)+'</div><div>'+paragraph('Customer',d.customer)+'</div></div>';
const row=(k,v,total=false)=>'<div class="line'+(total?' total':'')+'"><span>'+k+'</span><b>'+v+'</b></div>';
const acceptance=()=>'<section class="acceptance"><h2>Acceptance</h2><div class="two sign">'+['For the customer','For the supplier'].map(t=>
 '<div><strong>'+t+'</strong><div>Name and position</div><div>Signature</div><div>Date</div></div>').join('')+'</div></section>';
function fees(p){
 const fee=pennies(p.fee),deposit=pennies(p.deposit),monthly=pennies(p.monthly);
 requireData(fee!==null&&monthly!==null&&deposit!==null&&deposit<=fee&&(monthly||fee));
 return '<div class="box"><h2>Fees in GBP</h2>'+row('One-off project fee',pounds(fee))+
  row('Deposit included in project fee',pounds(deposit))+row('Project fee after deposit',pounds(fee-deposit))+
  row('Monthly support',pounds(monthly))+'</div>';
}
function invoice(p,i){
 const money=invoiceData(i);
 requireData(p.state==='Signed'&&money&&i.detail.pack===p.id&&i.deal===p.deal&&uuid.test(p.deal));
 const d=i.detail;
 requireData(validDate(p.accepted)&&d.supplied>=p.accepted&&d.supplied<=i.posted&&i.due>=i.posted&&
  ['Deposit','Project','Support'].includes(d.category)&&d.supplier===p.terms.supplier&&d.customer===p.terms.customer);
 return '<h1>Invoice</h1><p><strong>'+text(i.ref)+'</strong></p>'+parties(d)+
  '<div class="box">'+row('Invoice date',date(i.posted))+row('Supply date',date(d.supplied))+row('Due date',date(i.due))+'</div>'+
  paragraph(text(d.category),d.description)+
  '<div class="box">'+row('Invoice total',pounds(money.amount))+row('Received',pounds(money.paid))+
  row('Balance due',pounds(money.balance),true)+'<small>No VAT charged.</small></div>'+
  (money.balance?paragraph('Payment instructions',d.instructions)+paragraph('Payment reference',d.reference):'<h2>Paid in full</h2>');
}
export function printable(kind,p,i=null){
 requireData(['Proposal','Agreement','Invoice'].includes(kind)&&p&&uuid.test(p.id)&&p.terms&&Number.isSafeInteger(p.version)&&p.version>0);
 const signed=p.state==='Signed',draft=!['Approved','Signed'].includes(p.state);
 const ref='AUR · '+p.id.replaceAll('-','').slice(0,12).toUpperCase()+' · v'+p.version;
 let body,headline=kind,flag='';
 if(kind==='Invoice'){
  body=invoice(p,i);headline+=' · '+text(i.ref);
 }else{
  requireData(i===null);
  const t=p.terms,expired=!signed&&p.valid_until<today();
  if(draft)flag=p.state==='Withdrawn'?'DRAFT · WITHDRAWN':'DRAFT · FOR INTERNAL REVIEW';
  else if(expired)flag='EXPIRED · REVIEW REQUIRED';
  const signedInfo=signed?row('Acceptance recorded',date(p.accepted))+row('Start date',date(p.starts)):'';
  if(signed)requireData(p.accepted<=p.valid_until&&p.starts>=p.accepted);
  body=(flag?'<div class="warn">'+flag+'</div>':'')+'<h1>'+text(p.title)+'</h1><small>'+ref+'</small>'+parties(t)+
   '<div class="box">'+row(signed?'Original offer valid until':'Offer valid until',date(p.valid_until))+signedInfo+'</div>'+
   paragraph('Scope of work',t.scope)+paragraph('Delivery and timing',t.delivery)+paragraph('How success is measured',t.measure)+
   paragraph('Acceptance criteria',t.criteria)+paragraph('Exclusions',t.exclusions)+fees(p)+
   paragraph('Billing arrangements',t.billing)+paragraph('Terms',t.terms);
  if(kind==='Agreement'&&!flag){
   if(signed)body+='<h2>Acceptance recorded</h2><p>Refer to the separately signed original for signatures.</p>';
   else if(p.envelope)body+='<h2>Electronic signature</h2><p>Use the separate electronic signing process.</p>';
   else body+=acceptance();
  }
 }
 return '<!doctype html><html lang="en-GB"><head><meta charset="utf-8">'+
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">'+
  '<meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width,initial-scale=1">'+
  '<title>Aurel Group · '+headline+'</title><style>'+css+'</style></head><body><main>'+
  '<header><div class="brand">AUREL GROUP</div><strong>'+headline+'</strong></header>'+body+
  '<footer><span>Aurel Group</span><span>'+(flag?flag+' · ':'')+ref+'</span></footer></main></body></html>';
}
export function printDocument(kind,p,i=null){
 const page=printable(kind,p,i);
 const tab=window.open('about:blank','_blank');
 if(!tab)return false;
 try{
  tab.opener=null;
  tab.document.open();tab.document.write(page);tab.document.close();
  tab.focus();tab.print();return true;
 }catch{tab.close();throw Error('Unable to prepare the local print view.')}
}

// Single-line bank rows only. Strict quoting prevents column shifts or partial reads.
function cells(line){
 const out=[];let i=0;
 while(i<=line.length){
  let s='';
  if(line[i]==='"'){
   i++;let closed=false;
   while(i<line.length){
    if(line[i]!=='"'){s+=line[i++];continue}
    if(line[i+1]==='"'){s+='"';i+=2;continue}
    i++;closed=true;break;
   }
   if(!closed||i<line.length&&line[i]!==',')return null;
  }else{
   while(i<line.length&&line[i]!==','){
    if(line[i]==='"')return null;
    s+=line[i++];
   }
  }
  out.push(s);i++;
  if(out.length>4)return null;
 }
 return out.length===4?out:null;
}
function bankDate(v){
 const m=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v);
 const d=m?m[3]+'-'+m[2]+'-'+m[1]:v;
 return validDate(d)?d:null;
}
function bankMoney(s){
 if(!/^(?:£|GBP ?)?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(s))return null;
 return pennies(s.replace(/^(?:£|GBP ?)/,'').replaceAll(',',''));
}
export function matchPayments(text,invoices){
 const malformed=(skipped=0)=>({matches:[],skipped,error:'Use single-line CSV rows with Date,Reference,Amount,Transaction ID in that order.'});
 if(typeof text!=='string'||!Array.isArray(invoices)||text.length>2000000)return malformed();
 const rows=text.replace(/^\uFEFF/,'').split(/\r\n|\r|\n/).filter(x=>x.trim());
 const header=rows.shift(),n=rows.length;
 if(!header||!n||n>10000||cells(header)?.join(',')!=='Date,Reference,Amount,Transaction ID')return malformed(n);
 const indexed=new Map(),seen=new Set(),tx=new Map(),sum=new Map(),candidates=[];
 for(const i of invoices){
  if(!i)continue;
  const ok=invoiceData(i);
  for(const key of new Set([i.ref,i.detail?.reference])){
   if(typeof key!=='string'||!key.trim())continue;
   indexed.set(key,indexed.has(key)||!ok||i.link!==null?null:{...ok,id:i.id,posted:i.posted});
  }
  if(seen.has(i.id))seen.add('duplicate:'+i.id);
  seen.add(i.id);
 }
 const now=today();
 for(const line of rows){
  const parsed=cells(line);if(!parsed)return malformed(n);
  const [when,ref,amount,transaction]=parsed;
  const key=transaction.trim().toLowerCase(),posted=bankDate(when),pence=bankMoney(amount),i=indexed.get(ref);
  tx.set(key,(tx.get(key)||0)+1);
  if(!i||seen.has('duplicate:'+i.id)||!posted||posted>now||posted<i.posted||!pence||pence>i.balance||
    !/^[A-Za-z0-9][A-Za-z0-9._:/ -]{2,84}$/.test(transaction)||transaction.trim()!==transaction||key.startsWith('stripe:'))continue;
  sum.set(i.id,(sum.get(i.id)||0)+pence);
  candidates.push({i,key,transaction,posted,pence});
 }
 const matches=candidates.filter(({i,key})=>tx.get(key)===1&&sum.get(i.id)<=i.balance).map(({i,transaction,posted,pence})=>
  ({invoice:i.id,reference:transaction,posted,amount:(pence/100).toFixed(2)}));
 return {matches,skipped:n-matches.length};
}
