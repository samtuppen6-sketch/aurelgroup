import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tradeDesk} from '../public/trade-desk.js';
import {januaryReview} from '../public/january.js';
const esc=x=>String(x??'').replaceAll('<','&lt;').replaceAll('"','&quot;');
const safeUrl=x=>x?.startsWith('https://')?x:'#';
const tick=()=>new Promise(r=>setImmediate(r));
for(const admin of [true,false])test('Screening desk permissions and second confirmation · '+admin,async()=>{
 const calls=[],target={isConnected:true},out={};
 let dialog='';
 globalThis.document={getElementById:s=>s==='provero-panel'?target:out};
 const desk=tradeDesk({esc,safeUrl,money:String,open:(_,body)=>dialog=body,db:{async rpc(k,v){
   if(k==='aurel_trade_work')return {data:{admin,items:[],operator:admin?'Sam':'Neil'}};
   assert.equal(k,'aurel_provero_desk');calls.push(v.arg.cmd);
   return {data:{today:'2027-01-05',latest:'2027-02-04',active:false,attempts:0,configured:false,pilot:2,total:4,event:'<script>'}};
 }}});
 await desk.refresh();
 assert.equal(desk.render().includes('Screening desk'),admin);
 if(!admin){
  await assert.rejects(()=>desk.submit({dataset:{form:'tr-provero'}},{}));
  assert.deepEqual(calls,[]);return;
 }
 await desk.action('screen');
 assert.match(dialog,/provero-panel/);assert.doesNotMatch(target.innerHTML,/<script>/);
 assert.match(target.innerHTML,/PROVERO_API_KEY/);
 assert.match(target.innerHTML,/value="1" name="limit"/);
 await desk.action('provero-probe');
 assert.match(out.textContent,/not configured/);
 const form={dataset:{form:'tr-provero'}},v={approved:'on',scope:'pilot',age:'0',limit:'1',until:'2027-01-05',basis:'Synthetic confirmation'};
 globalThis.confirm=()=>false;
 await desk.submit(form,v);assert.deepEqual(calls,['status','probe']);
 globalThis.confirm=()=>true;
 await desk.submit(form,v);assert.deepEqual(calls,['status','probe','start','status']);
 await desk.action('provero-stop');assert.deepEqual(calls.slice(-2),['stop','status']);
});
for(const operator of ['Sam','Neil'])test(operator+' gets escaped review notes and issuer restrictions',async()=>{
 const handlers={},node={isConnected:true};
 const root={isConnected:true,addEventListener:(k,v)=>handlers[k]=v,replaceChildren(){},querySelector:()=>node};
 const db={rpc:async name=>name==='aurel_january_review'?{data:{operator,actions:[],cases:[],facts:[],notes:[]}}:
 {data:{operator,items:[{topic:'hold',name:'<script>',owner:'Neil',reg:'12345678',source:'javascript:no',due:'2026-12-29'},
 {topic:'hold',name:'Example A',owner:'Sam',reg:'00000000',due:'2026-12-24'},
 {topic:'inbox',name:'Example B',owner:'Neil',state:'no_match',observed:'2026-12-23'}]}}};
 globalThis.window=new EventTarget();
 const a=januaryReview({root,db,esc,safeUrl});await tick();
 handlers.click({target:{closest(){return this},dataset:{jan:'Review list'},matches:()=>false}});await tick();
 assert.match(node.innerHTML,/&lt;script>/);
 assert.doesNotMatch(node.innerHTML,/javascript:|<script>/);
 assert.equal(node.innerHTML.includes('Example A'),operator==='Sam');
 assert.equal(node.innerHTML.includes('Example B'),operator==='Sam');
 assert.match(node.innerHTML,/Internal launch test plan/);a.stop();
});
