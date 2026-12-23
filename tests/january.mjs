// Entirely offline. Browser services, auth, firms and RPC responses are synthetic.
import test from 'node:test';
import assert from 'node:assert/strict';
import {januaryReview} from '../public/january.js';
import {readFileSync} from 'node:fs';
const tick=()=>new Promise(r=>setImmediate(r));
const application=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const esc=x=>String(x??'').replaceAll('<','&lt;').replaceAll('"','&quot;');
const safeUrl=x=>x?.startsWith('https://')?x:'#';
for(const operator of ['Sam','Neil'])test(operator+' sees scoped forms and held notes, no outbound operation',async()=>{
 assert.match(application,/'#january':'january'/);
 assert.match(application,/january\?\.stop\(\)/);
 const admin=operator==='Sam',log=[],handlers={},alerts=[];
 const board={operator,
   actions:['Neil','Sam + Neil'].map((lead,i)=>({lead,task:String(i),revision:4,department:'Check',value:1})),
   cases:[{firm:'additional',name:'New lead',reg:'00000001',cohort:'Other',revision:null},{firm:'sample',name:'Example <script>',reg:'00000000',cohort:'A',revision:6,validation:{source:'javascript:evil()',support:'https://example.org/'}}],
   facts:[{id:'additional-fact',firm:'additional',kind:'Employer to check',status:'Pending',source:'https://example.org/vacancy',published:new Date().toISOString().slice(0,10),review_after:'2099-01-01'},{id:'fact',firm:'sample',kind:'Contract',status:'Pending'}],
   notes:[{id:'draft',firm:'sample',state:'Draft',revision:9,body:{summary:'Example <script>'}}]};
 let fail=false;
 const db={rpc:async(name,{arg})=>{
   assert.equal(name,'aurel_january_review');
   log.push(arg);
   if(fail)return {error:{message:'internal'}};
   if(arg.cmd==='trial')return {data:{stats:{frozen:0,firms:0,scored:0,cards:0,audited:0}}};
   return {data:arg.cmd==='board'?board:{ok:true}};
 }};
 const fields={},childEvents={},child={
   set innerHTML(html){
     this.text=html;
     for(const [,v] of html.matchAll(/data-v="([^"]+)"/g))fields[v]={dataset:{v},value:'',checked:false,disabled:false,closest(){return this},pause(){},load(){},removeAttribute(){},replaceChildren(){}};
   },
   querySelector:s=>fields[s.split('"')[1]],replaceChildren(){this.text=''},addEventListener:(k,v)=>{childEvents[k]=v}
 };
 const root={isConnected:true,innerHTML:'',addEventListener:(k,v)=>{handlers[k]=v},replaceChildren(){this.innerHTML=''},querySelectorAll:()=>[],querySelector:()=>child};
 const old=globalThis.FormData;
 globalThis.FormData=class{constructor(f){return Object.entries(f.data)}};
 globalThis.window=Object.assign(new EventTarget(),{confirm:()=>true});
 const jan=januaryReview({root,db,esc,safeUrl,notify:m=>alerts.push(m)});
 try{
   const click=(jan,selector)=>handlers.click({target:{closest(){return this},dataset:{jan},matches:s=>s===selector}});
   const save=async(i,decision,cmd,why='Synthetic reason for review')=>{
     const target={closest(){return this},dataset:{reviewIndex:String(i)},data:{decision,why,minutes:'',cost_gbp:'',rechecked:'on'},querySelector:()=>({disabled:false})};
     handlers.input({target});assert.ok(jan.dirty());
     await handlers.submit({target,preventDefault(){}});
     if(cmd)assert.equal(log.at(-2).cmd,cmd);
   };
   await tick();
   assert.equal((root.innerHTML.match(/<form /g)||[]).length,admin?1:2);
   assert.equal(root.innerHTML.includes('Comparison'),admin);
   await save(0,'Reviewed',null,'Too short');assert.equal(log.length,1);
   await save(0,'Reviewed','decide');
   assert.equal(log.at(-2).task,admin?'1':'0');
   if(admin){click('Comparison');await tick();assert.equal(log.at(-1).cmd,'trial')}
   click('Firms');
   handlers.change({target:{value:'additional',matches:s=>s==='[data-firm]'}});
   assert.doesNotMatch(root.innerHTML,/data-conversation|Review company|Conversation notes/);
   assert.match(root.innerHTML,/<option>Accepted/);
   await save(0,'Accepted','fact');
   assert.equal(log.at(-2).id,'additional-fact');
   handlers.change({target:{value:'sample',matches:s=>s==='[data-firm]'}});
   assert.doesNotMatch(root.innerHTML,/javascript:|<script>/);
   assert.equal(root.innerHTML.includes('Review note for internal use'),admin);
   await save(0,'Park','case');
   assert.equal(log.at(-2).minutes,null);
   assert.equal(log.at(-2).revision,6);
   assert.doesNotMatch(root.innerHTML,/<option>Accepted/);
   await save(1,'Rejected','fact');
   if(admin)await save(2,'Approved','note_review');
   click(null,'[data-conversation]');
   const input=(key,val)=>{const target=fields[key];target[typeof val==='boolean'?'checked':'value']=val;childEvents.input({target})};
   input('method','Telephone');input('basis','Synthetic permission for review');input('notice',true);
   assert.ok(fields.capture.disabled);
   input('summary','Internal check');input('reviewed',true);
   await childEvents.click({target:fields.save});
   assert.notEqual(log.at(-1).cmd,'note');
   input('consent',true);input('reviewed',true);
   await childEvents.click({target:fields.save});
   assert.deepEqual(Object.keys(log.at(-1)).sort(),['basis','body','cmd','firm','id','method','mode','permitted','reviewed']);
   assert.equal(log.at(-1).mode,'manual');
   assert.equal(log.at(-1).permitted,true);
   assert.equal(log.at(-1).reviewed,true);
   assert.equal(log.at(-1).firm,'sample');
   assert.equal(log.at(-1).cmd,'note');
   fail=true;click(null,'[data-reload]');await tick();
   assert.match(root.innerHTML,/review unavailable/);
   assert.doesNotMatch(root.innerHTML,/Example|internal/);
   assert.equal(child.text,'');
 }finally{jan.stop();globalThis.FormData=old;delete globalThis.window}
});
