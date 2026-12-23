import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {summarise,warnings,triage,executive} from '../public/executive.js';

const task=(task,value,lead='Sam')=>({
  task,department:'Department '+task,lead,value,metric:'Items',objective:'Verify',detail:'<script>not code</script>',
  previous:0,previous_day:'2026-12-22',observed:'2026-12-23T10:00:00Z',due:'2026-12-24',revision:4
});
const report=()=>({
  today:'2026-12-23',asof:'2026-12-23T10:20:00Z',
  pipeline:{open_fees:1000,open_deals:1,late:0,missing:0,recurring:150,uncosted:0,renewals:0},
  operations:{held:true,unhandled:0,armed:0,mail_enabled:false,connected:2,due_tasks:0,draft_tasks:0,draft_notes:0},
  coverage:{firms:20,routes:12,unscreened:17,research:3,cleared:0},
  bills:{outstanding:300,overdue:0,late_invoices:0},
  departments:Array.from({length:11},(_,i)=>task(String(i+1).padStart(2,'0'),2,i===2?'Neil':'Sam')),
  checks:[{area:'Before release',label:'Verify identity <iframe>',owner:'Sam'}],
  totals:['today','yesterday','week','lastWeek','month','quarter','jan','feb','mar','q1'].flatMap(name=>['Neil','Sam'].map(owner=>({
    name,owner,lo:name==='jan'?'2027-01-01':'2026-12-01',through:name==='jan'?'2027-01-31':'2026-12-31',
    attempts:5,conversations:2,sent:3,replies:1,booked:1,held:0,proposals:0,wins:owner==='Neil'?1:2,losses:1,
    signed:5000,projected:1,weighted:200.5,earned:150,collected:120,invoiced:420,cost:100,demand:1.5,missing_days:0
  })))
});
test('Partner rates use team denominators and revenue is distinct from signed fees and receipts',()=>{
 const d=report(),r=summarise(d.totals,'month');
 assert.equal(r.winRate,'60.0%');assert.equal(r.reach,'40.0%');
 assert.equal(r.earned,300);assert.equal(r.signed,10000);assert.equal(r.collected,240);assert.equal(r.weighted,401);
 const zero=r.partners.map(p=>({...p,wins:0,losses:0,attempts:0,conversations:0}));
 assert.equal(summarise(zero,'month').winRate,'—');
 assert.throws(()=>summarise([zero[0],zero[0]],'month'));
 assert.throws(()=>summarise([zero[0],{...zero[1],earned:null}],'month'));
});
test('Stale and overdue obligations outrank trends. A rise in referrals is not an unresolved backlog.',()=>{
 const d=report();
 d.departments[6].due='2026-12-21';d.departments[2].stale=true;
 d.departments[5].previous=null;d.departments[7].previous=5;
 d.operations.due_tasks=3;
 const list=triage(d),at=key=>list.find(x=>x.task===key);
 assert.deepEqual(list.slice(0,4).map(x=>x.task),['03','07','01','10']);
 assert.equal(at('11').reason,'Review due');
 assert.equal(at('08').change,-3);assert.equal(at('06').change,null);
 assert.match(at('09').recommendation,/3 internal actions/);
 assert.match(at('10').recommendation,/17 firms/);
});
test('Recommendations surface mismatched holds, missing forecasts, unhandled replies, overdue invoices and launch evidence',()=>{
 const d=report();assert.equal(warnings(d).length,1);
 d.operations.mail_enabled=true;d.operations.unhandled=1;
 d.bills.late_invoices=1;d.bills.overdue=200;d.pipeline.missing=2;
 const alerts=warnings(d);
 assert.match(alerts[0].headline,/switches/);assert.match(alerts[1].headline,/replies/);
 assert.ok(alerts.some(a=>a.headline.includes('£200')));assert.ok(alerts.some(a=>a.detail.includes('2 estimates')));
});
test('Director view uses a bounded aggregate and revision-checked department decisions. Stale access clears private totals.',async()=>{
 const orig=globalThis.window;globalThis.window=new EventTarget();
 const d=report(),handlers={},log=[],alerts=[],score={},form={dataset:{dept:'01'},elements:{decision:{value:'Reviewed'},why:{value:'Checked the existing record.'}}};
 let denied=false;
 const root={innerHTML:'',isConnected:true,replaceChildren(){this.innerHTML=''},addEventListener:(k,f)=>handlers[k]=f,
   querySelector:()=>score,querySelectorAll:s=>s==='form[data-dept]'?[form]:[]};
 const db={rpc:async(name,{arg})=>{
   log.push([name,arg]);if(denied)return {error:{message:'internal detail'}};
   return {data:name==='aurel_executive'?d:{ok:true}};
 }};
 const wait=()=>new Promise(r=>setImmediate(r));
 const view=executive({root,db,notify:m=>alerts.push(m),esc:v=>String(v).replaceAll('<','&lt;')});
 try{
   await wait();
   assert.deepEqual(log,[['aurel_executive',{cmd:'report'}]]);assert.match(root.innerHTML,/£100,000/);
   assert.match(root.innerHTML,/£300,000/);assert.doesNotMatch(root.innerHTML,/<script>|<iframe>|data-dept="03"/);
   assert.match(root.innerHTML,/data-dept="01"/);
   handlers.change({target:{matches:()=>true,value:'jan'}});assert.match(score.innerHTML,/future period/);
   handlers.input({target:{closest:()=>form}});assert.equal(view.dirty(),true);
   await handlers.submit({target:{closest:()=>form},preventDefault(){}});
   assert.deepEqual(log[1],['aurel_january_review',{cmd:'decide',task:'01',revision:4,decision:'Reviewed',why:'Checked the existing record.'}]);
   assert.equal(view.dirty(),false);assert.equal(log.length,3);
   denied=true;handlers.click({target:{closest:()=>true}});await wait();
   assert.match(root.innerHTML,/unavailable/);assert.doesNotMatch(root.innerHTML,/internal detail|£100,000/);
 }finally{view.stop();globalThis.window=orig}
 assert.equal(root.innerHTML,'');
 const source=readFileSync(new URL('../public/executive.js',import.meta.url),'utf8');
 assert.doesNotMatch(source,/\.insert\(|\.update\(|fetch\(|localStorage|sessionStorage|\.invoke\(|mailto:|tel:/);
});
