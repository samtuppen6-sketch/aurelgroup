import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {billingOptions,priority,commercial} from '../public/commercial.js';
import {warnings} from '../public/executive.js';

const today='2026-12-23';
test('Deposit comes first. Remaining fees deduct all project invoices, support stays independent',()=>{
 const p={deposit:250.11,fee:1000.10,starts:'2026-12-26',monthly:120};
 assert.deepEqual(billingOptions(p,[],today),[{kind:'Deposit',amount:'250.11'}]);
 const rows=[{amount:250.11,detail:{category:'Deposit'}},{amount:120,detail:{category:'Support'}}];
 assert.deepEqual(billingOptions(p,rows,p.starts),[{kind:'Project',amount:'749.99'},{kind:'Support',amount:'120.00'}]);
 rows.push({amount:749.99,detail:null});
 assert.deepEqual(billingOptions(p,rows,today),[]);
 assert.equal(priority({issues:1,due:today},today)[0],0);
});
test('Executive reviews flag live delivery and payment exceptions',()=>{
 const d={operations:{connected:2,waiting:1,due_steps:2,payment_review:1,unsigned:3,unbilled:1,reviews:2},checks:[],pipeline:{open_deals:1},bills:{},departments:Array(11).fill({})};
 assert.deepEqual(warnings(d).map(x=>x.view),['commercial','delivery','commercial','commercial','commercial','commercial']);
});
test('Navigation resolves versioned local modules and excludes finance routes from the partner menu',()=>{
 const src=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const views=src.match(/const personalViews=\[(.*?)\]/)[1];
 for(const name of ['profile','delivery','practice','phoneplan'])assert.ok(views.includes("'"+name+"'"));
 for(const name of ['executive','commercial','money'])assert.ok(!views.includes("'"+name+"'"));
 const visited=new Set();
 function verify(name){
   if(visited.has(name))return;visited.add(name);
   const file=readFileSync(new URL('../public/'+name,import.meta.url),'utf8');
   for(const [,mod] of file.matchAll(/from '\.\/([\w-]+\.js)(?:\?[^']*)?'/g))verify(mod);
 }
 verify('app.js');
 for(const key of ['profile','commercial','rehearsal','documents','phone-plan','delivery','executive'])assert.ok(visited.has(key+'.js'));
});
const tick=()=>new Promise(r=>setImmediate(r));
test('Director profile uses held previews only, rechecks confirmation, preserves failed edits and clears on loss of access',async()=>{
 const prev=globalThis.window,old=globalThis.FormData;
 globalThis.window=Object.assign(new EventTarget(),{confirm:()=>true});
 globalThis.FormData=class{constructor(f){return Object.entries(f.fields)}};
 const events=[],logs=[],calls=[],listeners={},results=[];
 const root={innerHTML:'',isConnected:true,addEventListener:(k,fn)=>listeners[k]=fn,querySelector:()=>null,querySelectorAll:()=>[],replaceChildren(){this.innerHTML=''}};
 const a={id:'deal1',title:'Quote <script>',company:'Example',owner:'Neil',stage:'Discovery',fee:4500,monthly:0,revision:1};
 const r={id:a.id,revision:1,pack:null,steps:[],history:[],invoices:[]};
 let deny=false,fail=true;
 const db={functions:{invoke:async(name,{body})=>{calls.push(body);return {data:{card:false,sign:false}}}},rpc:async(name,{arg})=>{
  assert.equal(name,'aurel_commercial');logs.push(arg);
  if(deny||arg.cmd==='prepare'&&fail)return {error:{message:'internal detail'}};
  if(arg.cmd==='list')return {data:{today,accounts:[a],proposals:[]}};
  if(arg.cmd==='detail')return {data:r};
  if(arg.cmd==='prepare')r.pack={...a,state:'Draft',version:1,terms:{scope:'<bad>'},valid_until:today,id:'ab-cd',revision:1,deposit:1500};
  return {data:{ok:true,deal:a.id}};
 }};
 const controller=commercial({root,db,initial:a.id,notify:m=>events.push(m),esc:s=>String(s??'').replaceAll('<','&lt;')});
 const form={fields:{confirmed:'on',scope:'Test scope'},dataset:{commercial:'prepare'},reportValidity:()=>true,elements:{namedItem:()=>({checked:true})}};
 const target={closest:()=>form};
 try{
  await tick();assert.match(root.innerHTML,/Save version for review/);assert.doesNotMatch(root.innerHTML,/<script>/);
  listeners.input({target});assert.equal(controller.dirty(),true);
  const submit=()=>listeners.submit({target,preventDefault(){},stopPropagation(){}});
  submit();await tick();assert.equal(controller.dirty(),true);assert.doesNotMatch(events.at(-1),/internal detail/);
  assert.equal(logs.at(-1).deal,a.id);assert.equal(logs.at(-1).revision,1);assert.equal(logs.at(-1).confirmed,true);
  fail=false;submit();await tick();assert.match(root.innerHTML,/Approve internally/);assert.doesNotMatch(root.innerHTML,/<bad>/);
  assert.equal(controller.dirty(),false);
  deny=true;listeners.click({target:{closest:()=>({dataset:{co:'refresh'}})}});await tick();
  assert.match(root.innerHTML,/Unable to confirm/);assert.doesNotMatch(root.innerHTML,/Example|internal detail/);
  assert.deepEqual(calls,[{cmd:'status'}]);
 }finally{controller.stop();globalThis.window=prev;globalThis.FormData=old}
});
