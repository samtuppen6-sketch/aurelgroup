import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {delivery,splitTasks} from '../public/delivery.js';

const make=(id,lead='Neil',extra={})=>({id,lead,revision:3,deal_revision:5,pack_revision:4,step:'QA',scope:'<script>only data</script>',company:'Fixture <img>',title:'Test project',criteria:'Compare results',
 status:'Open',due:'2026-12-22',position:1,...extra});
const pending=make('first','Neil',{report:'R',state:'Pending',hours:2.5,evidence:'Checked details',submitted:'2026-12-21'});
const snap=(operator,tasks)=>({today:'2026-12-23',operator,tasks});
test('Only the operator can submit assigned tasks. Sam sees submissions for review and no other unassigned tasks.',()=>{
 const list=[make('mine'),make('other','Sam'),pending,make('finished','Neil',{status:'Complete',state:'Approved'})];
 const neil=splitTasks(snap('Neil',list)),sam=splitTasks(snap('Sam',list));
 assert.deepEqual(neil.open.map(x=>x.id),['mine']);assert.equal(neil.late,1);
 assert.deepEqual(neil.waiting,[pending]);assert.equal(neil.review.length,0);
 assert.equal(neil.completed.length,1);assert.deepEqual(sam.review,[pending]);
 assert.deepEqual(sam.open.map(x=>x.id),['other']);assert.equal(sam.completed.length,0);
 assert.throws(()=>splitTasks(snap('Other',list)));
});
const tick=()=>new Promise(r=>setImmediate(r));
async function harness(initial,run){
 const old=globalThis.window;
 const calls=[],alerts=[],handlers={},source={initial,deny:false,fail:false,yes:true};
 const area={replaceChildren(){this.innerHTML=''},querySelector(){return null},contains:()=>true};
 const root={innerHTML:'',isConnected:true,replaceChildren(){this.innerHTML=''},addEventListener:(k,h)=>handlers[k]=h,querySelectorAll:()=>[]};
 const db={rpc:async(name,{arg})=>{
   assert.equal(name,'aurel_delivery');calls.push(arg);
   if(source.deny)return {error:{code:'42501',message:'private data'}};
   if(source.fail)throw Error('private data');
   return {data:arg.cmd==='list'?source.initial:{ok:true}};
 }};
 globalThis.window=Object.assign(new EventTarget(),{confirm:()=>source.yes});
 const desk=delivery({root,db,esc:s=>String(s).replaceAll('<','&lt;').replaceAll('"','&quot;'),notify:s=>alerts.push(s)});
 const click=(cmd,id='first')=>handlers.click({target:{closest:()=>({dataset:{delivery:cmd},closest:()=>({dataset:{job:id},querySelector:()=>area})})}});
 const submit=(fields)=>handlers.submit({preventDefault(){},target:{closest:()=>({elements:Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,{value:v}]))})}});
 try{await tick();await run({source,root,handlers,area,calls,alerts,desk,click,submit})}
 finally{desk.stop();globalThis.window=old}
 assert.equal(root.innerHTML,'');
}
test('Returned assignments retain feedback and revisions. Completion goes through a pending submission only.',async()=>{
 const t=make('first','Neil',{report:'previous',state:'Returned',guidance:'Include a measured outcome',hours:1.75,evidence:'Previous work',submitted:'2026-12-21'});
 await harness(snap('Neil',[t]),async({click,root,handlers,area,desk,submit,calls,alerts})=>{
   assert.doesNotMatch(root.innerHTML,/<img>|<script>|data-delivery="approve"/);
   assert.match(root.innerHTML,/Include a measured outcome/);
   await click('approve');assert.equal(calls.length,1);
   await click('submit');assert.match(area.innerHTML,/Previous work/);
   handlers.input({target:{closest:()=>true}});assert.equal(desk.dirty(),true);
   await submit({evidence:'Correction and outcome',hours:'1.555'});assert.equal(calls.length,1);assert.match(alerts[0],/hours/);
   await submit({evidence:'Correction and outcome',hours:'2.25'});
   assert.deepEqual(calls[1],{cmd:'submit',task:'first',report:'previous',revision:3,deal_revision:5,pack_revision:4,confirmed:true,evidence:'Correction and outcome',hours:2.25});
   assert.equal(desk.dirty(),false);
 });
});
test('Director approves the selected attempt without rewriting evidence. Returning a report requires specific feedback.',async()=>{
 await harness(snap('Sam',[pending]),async({click,root,source,submit,calls})=>{
   assert.match(root.innerHTML,/Approve and complete/);
   source.yes=false;await click('approve');assert.equal(calls.length,1);
   source.yes=true;await click('return');await submit({guidance:'More'});assert.equal(calls.length,1);
   await submit({guidance:'Please record the measured result.'});
   assert.equal(calls[1].cmd,'return');assert.equal(calls[1].report,'R');
   await click('approve');assert.deepEqual(calls[3],{cmd:'approve',task:'first',report:'R',revision:3,deal_revision:5,pack_revision:4,confirmed:true});
 });
});
test('No outcome entry before baseline. Failed network saves preserve edits. Access failure clears the delivery view.',async()=>{
 await harness(snap('Neil',[make('first'),make('blocked','Neil',{blocked:true})]),async({click,root,source,submit,calls,area,handlers,desk,alerts})=>{
   await click('submit','blocked');assert.equal(area.innerHTML,undefined);assert.match(root.innerHTML,/Waiting for baseline/);
   await click('submit');handlers.input({target:{closest:()=>true}});source.fail=true;
   await submit({evidence:'Test completion',hours:'1.25'});assert.equal(desk.dirty(),true);assert.match(alerts.at(-1),/unconfirmed/);
   source.fail=false;source.deny=true;await click('refresh');assert.doesNotMatch(root.innerHTML,/Fixture|private data/);assert.match(root.innerHTML,/unavailable/);
   assert.deepEqual(calls.map(x=>x.cmd),['list','submit','list']);
 });
 const src=readFileSync(new URL('../public/delivery.js',import.meta.url),'utf8');
 assert.doesNotMatch(src,/fetch\(|localStorage|sessionStorage|\.invoke\(|mailto:|tel:|aurel_commercial|\.from\(/);
});
