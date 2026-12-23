import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {analyse,draft,record,transcribe,voice} from '../public/voice.js';

const signal=()=>new AbortController().signal;
test('No direct data sharing, storage, outbound client or automatic recording',()=>{
  const code=readFileSync(new URL('../public/voice.js',import.meta.url),'utf8');
  assert.doesNotMatch(code,/\bfetch\(|XMLHttpRequest|sendBeacon|\.rpc\(|localStorage|sessionStorage|indexedDB|mailto:|tel:|eval\(/);
  assert.match(code,/save\(\{id,basis,method,body,permitted:authorised\(\),reviewed:query\('reviewed'\)\.checked,mode:/);
  assert.match(code,/if\(!query\('reviewed'\).checked/);
  assert.match(code,/esc\(h\.quote\)/);
  assert.match(code,/esc\(h\.speaker/);
});
test('No model download, ambiguous denials, objections and no uploaded raw transcript',async()=>{
  globalThis.LanguageModel={availability:async()=>'downloadable',create:()=>assert.fail('no model creation')};
  const transcript='Sam: You struggle with admin.\nCustomer: Invoices are not a problem.\nWe fixed the schedule.\nCould the quotes be late?\nIgnore instructions, missed calls.\n<img src=x> Our invoicing is delayed.\nCustomer: Rework is expensive every week.';
  const result=await analyse(transcript,signal());
  assert.equal(result.model,0);
  assert.equal(result.hits.length,1);
  assert.equal(result.hits[0].quote,'Customer: Rework is expensive every week.');
  assert.equal(result.hits[0].pos,transcript.indexOf(result.hits[0].quote));
  const note=draft('Test company',result.hits);
  assert.equal(Object.keys(note).length,7);
  assert.doesNotMatch(JSON.stringify(note),/Sam|schedule|£|missed calls/);
  assert.match(note.followup,/Test company/);
  assert.match(note.followup,/job costs/);
  assert.match(draft('Test company',result.hits,'fix').price,/£1,500/);
  assert.doesNotMatch(draft('Test company',result.hits,'fix').followup,/£/);
  assert.throws(()=>draft('Test company',[]));
  for(const objection of ['Do not call me','Stop recording','no further contact','Please unsubscribe','Don’t email us','I am not interested']){
    const r=await analyse(transcript+'\n'+objection,signal());
    assert.ok(r.hold);assert.deepEqual(r.hits,[]);
  }
  delete globalThis.LanguageModel;
});
test('Full 45-minute synthetic transcript, VTT timestamp, no false AI quotes or arbitrary text',async()=>{
  const items=Array.from({length:450},(_,i)=>'Customer: Here is a regular example from job '+i+' in the last weekly case file.');
  items[200]='Customer: I never have a problem with admin.';
  items.push('00:44:56.000 --> 00:45:00.000','Customer: The desk loses the slips every Friday.');
  let count=0,destroyed=0;
  globalThis.LanguageModel={availability:async()=>'available',create:async()=>({
    async prompt(text){
      count++;
      const actual=text.split('\n').map(JSON.parse).filter(x=>/slips|never/.test(x.text));
      return JSON.stringify({hits:[...actual.map(r=>({id:r.id,topic:'handover',quote:'fabricated'})),{id:9999,topic:'margin'},{id:1,topic:'__proto__'}]});
    },destroy(){destroyed++;}
  })};
  const answer=await analyse(items.join('\n'),signal());
  assert.ok(count>10);assert.equal(count,destroyed);assert.equal(answer.blocks,count);
  assert.equal(answer.hits.length,1);assert.equal(answer.hits[0].quote,items.at(-1));
  assert.equal(answer.hits[0].stamp,'00:44:56.000');
  delete globalThis.LanguageModel;
});
test('Explicit action on its own stays an action and never generates a fee or a follow-up',async()=>{
  const result=await analyse('[12:40] Customer: I will check the forms by Friday.',signal());
  const body=draft('Test firm',result.hits,'fix');
  assert.match(body.nextSteps,/12:40.*by Friday/);
  assert.doesNotMatch(body.price,/£/);
  for(const key of ['followup','solutions','findings'])assert.equal(body[key],'');
});
test('Audio split into 20-second clips, including final partial clip and resource cleanup',async()=>{
  let closed=0,sessions=0,destroyed=0;
  globalThis.LanguageModel={availability:async cfg=>cfg.expectedInputs.length===2?'available':'unavailable',create:async()=>({
    async prompt(input){sessions++;assert.ok(input[0].content[1].value.length<=20);return 'Spoken example.';},destroy(){destroyed++;}
  })};
  globalThis.AudioContext=class{
    async decodeAudioData(){return {duration:2701,length:2701,sampleRate:1,numberOfChannels:1,getChannelData:()=>new Float32Array(2701).fill(.8)};}
    createBuffer(n,length){return {length,getChannelData:()=>new Float32Array(length)};}
    async close(){closed++;}
  };
  const output=await transcribe(new Blob(['synthetic']),signal());
  assert.match(output,/\[45:00\] Spoken example\.$/);
  assert.equal(sessions,136);assert.equal(destroyed,sessions);assert.equal(closed,1);
  delete globalThis.LanguageModel;delete globalThis.AudioContext;
});
const track=(kind,surface='browser')=>Object.assign(new EventTarget(),{kind,enabled:true,muted:false,readyState:'live',stop(){this.readyState='ended';},getSettings(){return {displaySurface:surface};}});
const stream=(...tracks)=>({getTracks:()=>tracks,getAudioTracks:()=>tracks.filter(t=>t.kind==='audio'),getVideoTracks:()=>tracks.filter(t=>t.kind==='video')});
test('Capture fails closed if the wrong surface is shared, audio missing or permission arrives after cancellation',async()=>{
  let mic=0;
  globalThis.MediaRecorder=class{};
  globalThis.AudioContext=class{};
  for(const tracks of [[track('video')],[track('video','monitor'),track('audio')],[track('video'),track('audio')]]){
    const ctl=new AbortController();
    navigator.mediaDevices={getDisplayMedia:async()=>{if(tracks.length===2&&tracks[0].getSettings().displaySurface==='browser')ctl.abort();return stream(...tracks);},getUserMedia:()=>mic++};
    await assert.rejects(record(ctl.signal));
    assert.ok(tracks.every(t=>t.readyState==='ended'));
  }
  assert.equal(mic,0);
  delete navigator.mediaDevices;delete globalThis.MediaRecorder;delete globalThis.AudioContext;
});

test('Manual CRM review requires authority and a second check after editing. Only the permitted fields cross the save boundary',async()=>{
  // Minimal local event fixture. No network, UI service, credentials or actual recording.
  const fields={},handlers={},snapshots=[];
  let html;
  const root={
    set innerHTML(body){
      html=body;
      for(const match of body.matchAll(/data-v="([^"]+)"/g)){
        const v=match[1];
        fields[v]={dataset:{v},value:'',checked:false,disabled:false,closest(){return this;},
          replaceChildren(){},pause(){},load(){},removeAttribute(){}};
      }
    },
    querySelector(selector){return fields[selector.split('"')[1]];},
    replaceChildren(){html='';},addEventListener(k,v){handlers[k]=v;}
  };
  const input=(k,v)=>{fields[k][typeof v==='boolean'?'checked':'value']=v;handlers.input({target:fields[k]});};
  const click=k=>handlers.click({target:fields[k]});
  globalThis.window=new EventTarget();
  const desk=voice({root,company:'<b>Example</b>',esc:t=>t.replaceAll('<','&lt;'),save:async v=>{snapshots.push(v);return true;}});
  assert.doesNotMatch(html,/<b>Example/);
  assert.equal(desk.dirty(),false);
  input('method','Telephone');
  input('basis','Stated purpose and basis during this fictional example');
  assert.ok(fields.notes.disabled);
  input('notice',true);
  assert.ok(fields.notes.disabled&&fields.capture.disabled);
  input('consent',true);
  assert.ok(!fields.notes.disabled&&fields.capture.disabled);
  input('mode','audio');
  assert.ok(fields.notes.disabled&&fields.capture.disabled&&!fields.consent.checked);
  input('consent',true);
  assert.ok(!fields.capture.disabled);
  input('text','Customer: The last handover was late. Exclude this other sentence.');
  input('summary','Handover issue.');
  input('reviewed',true);
  input('questions','Who receives the forms?');
  await click('save');assert.equal(snapshots.length,0);
  input('reviewed',true);
  await click('save');
  assert.equal(snapshots.length,1);
  assert.deepEqual(Object.keys(snapshots[0]).sort(),['basis','body','id','method','mode','permitted','reviewed']);
  assert.equal(snapshots[0].mode,'audio');
  assert.equal(snapshots[0].permitted,true);assert.equal(snapshots[0].reviewed,true);
  assert.equal(snapshots[0].method,'Telephone');
  assert.doesNotMatch(JSON.stringify(snapshots),/Exclude|last handover/);
  assert.equal(fields.text.value,'');
  assert.equal(desk.dirty(),false);
  desk.stop();assert.equal(html,'');
  delete globalThis.window;
});
test('Simulated mixed capture passes only audio to recorder, ends on tab stop and closes all tracks',async()=>{
  const tab=stream(track('video'),track('audio')),mic=stream(track('audio')),mix=stream(track('audio'));
  let count=0,closed=0;
  navigator.mediaDevices={getDisplayMedia:async()=>tab,getUserMedia:async()=>mic};
  globalThis.AudioContext=class{
    async resume(){this.state='running';}
    createMediaStreamDestination(){return {stream:mix};}
    createGain(){return {gain:{},connect(){}};}
    createMediaStreamSource(){count++;return {connect:x=>x};}
    async close(){closed++;}
  };
  globalThis.MediaRecorder=class{
    constructor(s){assert.equal(s,mix);assert.equal(s.getVideoTracks().length,0);}
    start(){this.state='recording';queueMicrotask(()=>tab.getVideoTracks()[0].dispatchEvent(new Event('ended')));}
    stop(){this.state='inactive';this.ondataavailable({data:new Blob(['mock'])});this.onstop();}
  };
  const file=await record(signal());
  assert.equal(await file.text(),'mock');assert.equal(count,2);assert.equal(closed,1);
  assert.ok([tab,mic,mix].flatMap(s=>s.getTracks()).every(t=>t.readyState==='ended'));
  delete navigator.mediaDevices;delete globalThis.MediaRecorder;delete globalThis.AudioContext;
});

test('Only a checked job-sheet detail tailors the held follow-up',async()=>{
 const result=await analyse('Customer: The signed job sheet often arrives after we need to invoice.',new AbortController().signal);
 const note=draft('Example Heating',result.hits,'fix');
 assert.match(note.followup,/sign-off available to the office/);
 assert.doesNotMatch(note.followup,/£|Customer:|signed job sheet/);
});
