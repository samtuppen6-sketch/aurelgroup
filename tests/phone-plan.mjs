import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {estimate,defaults,rehearse,readiness,phonePlan} from '../public/phone-plan.js';

test('UK callback model separates two billed calls, failed attempts, recording, retention and conversion',()=>{
 const p=estimate(defaults);
 assert.deepEqual([p.operator,p.business,p.audio,p.usd,p.gbp,p.remaining],[700,500,500,34.25,26.773225,null]);
 assert.equal(estimate({...defaults,connected:300,missed:300}).usd,95.75);
 const trial=estimate({...defaults,connected:1,missed:0,talk:60,setup:1,recorded:0,budget:2});
 assert.equal(trial.operator,2);assert.equal(trial.business,1);assert.equal(trial.audio,0);assert(trial.remaining<0);
 const zero=estimate({...defaults,connected:0,missed:0,inbound:10,forwarded:2,retained:20});
 assert.equal(zero.usd,3.671);assert.equal(zero.perCall,null);
 assert.equal(estimate({...defaults,transcript:'0.05'}).usd,59.25);
});
test('Rates and durations reject missing, malformed and out of range input',()=>{
 for(const settings of [{fx:0},{talk:''},{setup:-2},{mobile:'1e-2'},{inbound:4,forwarded:5},{recorded:101},{connected:0.1},{budget:'$40'}])
   assert.throws(()=>estimate({...defaults,...settings}),RangeError);
});
test('Availability never opens a stream or starts a model',async()=>{
 let opens=0;
 const open=()=>{opens++};
 const host={isSecureContext:true,AudioContext:true,MediaRecorder:true,navigator:{mediaDevices:{getUserMedia:open,getDisplayMedia:open}},
   AUREL_CONFIG:{googleMeetClientId:'1234-demo.apps.googleusercontent.com'},
   LanguageModel:{availability:async()=>'downloadable',create:open}};
 assert.deepEqual(await readiness(host),{secure:true,compatible:true,google:true,model:false,speech:false});
 assert.equal(opens,0);
 const src=readFileSync(new URL('../public/phone-plan.js',import.meta.url),'utf8');
 assert.doesNotMatch(src,/fetch\(|\.invoke\(|\.rpc\(|localStorage|sessionStorage|sendBeacon|tel:|mailto:/);
});
test('Offline rehearsal processes both channels and refuses an objection',async()=>{
 const c=new AbortController();
 const a=await rehearse('telephone',c.signal),b=await rehearse('meet',c.signal);
 assert.match(a.body.findings,/invoices/);assert.match(a.follow,/sign-off/);
 assert.match(b.proposal,/spreadsheets/);assert.match(b.body.nextSteps,/Monday/);
 assert.deepEqual(await rehearse('objection',c.signal),{hold:true});
 c.abort();await assert.rejects(rehearse('telephone',c.signal));
});
test('Director planner uses local examples, resets and clears stale totals',async()=>{
 const prev=globalThis.window;globalThis.window=new EventTarget();
 const controls={},events={};
 const root={isConnected:true,querySelector:s=>{const k=s.split('"')[1];return controls[k]??={value:defaults[k],replaceChildren(){this.innerHTML=''}}},
   addEventListener:(e,fn)=>events[e]=fn,replaceChildren(){this.innerHTML=''}};
 const click=k=>events.click({target:{closest:()=>({dataset:{planClick:k}})}});
 const ui=phonePlan({root,esc:String});
 try{
   assert.match(controls.totals.innerHTML,/£26.77/);
   click('large');assert.match(controls.totals.innerHTML,/£74.85/);
   controls.fx.value='';events.input({target:{dataset:{plan:'fx'}}});
   assert.match(controls.totals.innerHTML,/Check/);assert.equal(controls.breakdown.innerHTML,'');
   click('reset');assert.match(controls.totals.innerHTML,/£26.77/);
   click('objection');await new Promise(r=>setImmediate(r));assert.match(controls.sample.innerHTML,/Objection detected/);
   ui.stop();assert.equal(root.innerHTML,'');
 }finally{globalThis.window=prev}
});
