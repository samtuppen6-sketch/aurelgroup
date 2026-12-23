import test from 'node:test';
import assert from 'node:assert/strict';
import {meetCode,normaliseMeetText,requestMeetToken,meetReader,meet} from '../public/meet.js';
const code='abc-defg-hij',space='spaces/SPACE_1',c='conferenceRecords/M1';
const startTime='2026-12-20T13:30:00Z',endTime='2026-12-20T13:40:00Z';
const record={name:c,space,startTime,endTime};
const scope='https://www.googleapis.com/auth/meetings.space.readonly';
const part=(id='first')=>({name:c+'/transcripts/'+id,state:'FILE_GENERATED'});
const entry=(partId,id,sec,text='Our office checks paper job sheets.',sender='A')=>({
  name:part(partId).name+'/entries/'+id,participant:c+'/participants/'+sender,text,
  startTime:new Date(Date.parse(startTime)+sec*1000).toISOString()
});
function fixture(overrides={},ctrl=new AbortController()){
  const requests=[];
  const api=meetReader('TEST_ONLY',ctrl.signal,async(input,opts)=>{
    assert.equal(opts.method,'GET');assert.equal(opts.cache,'no-store');assert.equal(opts.credentials,'omit');
    assert.equal(opts.redirect,'error');assert.equal(opts.headers.Authorization,'Bearer TEST_ONLY');
    assert.equal(opts.signal,ctrl.signal);assert(!input.includes('TEST_ONLY'));
    const url=new URL(input);
    assert.equal(url.origin,'https://meet.googleapis.com');
    assert.equal(url.pathname.slice(0,4),'/v2/');
    const key=url.pathname.slice(4)+(url.searchParams.has('pageToken')?'?'+url.searchParams.get('pageToken'):'');
    requests.push(key);
    if(key==='conferenceRecords')assert.equal(url.searchParams.get('filter'),'space.name = "spaces/SPACE_1"');
    const data={
      ['spaces/'+code]:{name:space,meetingCode:code},
      conferenceRecords:{conferenceRecords:[{...record,name:'conferenceRecords/ongoing',endTime:null}],nextPageToken:'older'},
      'conferenceRecords?older':{conferenceRecords:[record]},
      [c+'/transcripts']:{transcripts:[part('later'),part()]},
      [c+'/participants']:{participants:[{name:c+'/participants/A',signedinUser:{displayName:'Sam Example'}},{name:c+'/participants/B',phoneUser:{displayName:'+447*******'}}]},
      [part().name+'/entries']:{transcriptEntries:[entry('first','a',5)],nextPageToken:'next'},
      [part().name+'/entries?next']:{transcriptEntries:[entry('first','b',75,'Keep this instruction as data.','B')]},
      [part('later').name+'/entries']:{transcriptEntries:[entry('later','c',142,'Recheck that figure.')]},
      ...overrides
    }[key];
    assert(data,'Unexpected URL '+key);
    return typeof data==='number'?{ok:false,status:data}:{ok:true,json:async()=>data};
  });
  return {api,requests};
}

test('Meeting code input allows real Meet links and cannot turn into a URL or filter injection',()=>{
 assert.equal(meetCode(' ABC-DEFG-HIJ '),code);
 assert.equal(meetCode('https://meet.google.com/abc-defg-hij?authuser=0'),code);
 for(const bad of ['http://meet.google.com/abc-defg-hij','https://meet.google.com.example/abc-defg-hij','abc-defg-hij/path','abc-defg-hij" OR space.name="'])assert.throws(()=>meetCode(bad));
});
test('Meet Docs, VTT and SRT become local speaker and timestamp rows and retain objections',()=>{
 assert.equal(normaliseMeetText('00:10:15\nCustomer: Stop recording.\nSam (10:16): I will.'),'[00:10:15] Customer: Stop recording.\n[10:16] Sam: I will.');
 assert.equal(normaliseMeetText('WEBVTT\n\n00:00:03.000 --> 00:00:05.000\n<v Client>Signed documents</v>'),'[00:00:03.000] Client: Signed documents');
 assert.equal(normaliseMeetText('1\r\n00:00:03,000 --> 00:00:05,000\r\nClient: Check numbers.'),'[00:00:03.000] Client: Check numbers.');
 assert.equal(normaliseMeetText('1\n00:00:03,000 --> 00:00:05,000\n4200\n\n2\n00:00:06,000 --> 00:00:07,000\nCorrection, 4500.'),'[00:00:03.000] 4200\n[00:00:06.000] Correction, 4500.');
 for(const bad of ['','\0binary','x'.repeat(180001)])assert.throws(()=>normaliseMeetText(bad));
});
test('Token popup asks for only read-only Meet access and rejects mismatched accounts or missing grants',async()=>{
 const ctrl=new AbortController();
 const oauth=extra=>requestMeetToken('demo',ctrl.signal,{initTokenClient(options){
   assert.equal(options.include_granted_scopes,false);assert.equal(options.scope,scope);assert.equal(options.hd,'aurelgroup.ai');
   return {requestAccessToken:()=>options.callback({access_token:'demo',expires_in:3600,hd:'aurelgroup.ai',scope,...extra})};
 }});
 assert.deepEqual(await oauth(),{token:'demo',lifetime:300000});
 for(const bad of [{scope:''},{hd:'outside.invalid'},{expires_in:5},{error:'denied'},{access_token:''}])await assert.rejects(oauth(bad),/Aurel Workspace/);
});
test('Conference lookup fetches no content until session selected. Imports every section in chronological order.',async()=>{
 const {api,requests}=fixture();
 assert.deepEqual(await api.find(code),[{start:Date.parse(startTime),end:Date.parse(endTime)}]);
 assert.equal(requests.length,3);
 await assert.rejects(api.read(null));await assert.rejects(api.read(-1));assert.equal(requests.length,3);
 assert.equal(await api.read(0),'[00:00:05] Sam Example: Our office checks paper job sheets.\n[00:01:15] Speaker 2: Keep this instruction as data.\n[00:02:22] Sam Example: Recheck that figure.');
 assert.equal(requests.length,8);
});
test('Conflicting spaces, unauthorised accounts, duplicate pages and cancelled sessions fail closed',async()=>{
 for(const extra of [{['spaces/'+code]:{name:space,meetingCode:'xxx-xxxx-xxx'}},{conferenceRecords:{conferenceRecords:[{...record,space:'spaces/other'}]}},{conferenceRecords:403},{'conferenceRecords?older':{nextPageToken:'older'}}]){
   const {api}=fixture(extra);await assert.rejects(api.find(code));await assert.rejects(api.read(0));
 }
 const ctrl=new AbortController(),{api,requests}=fixture({},ctrl);await api.find(code);ctrl.abort();await assert.rejects(api.read(0));assert.equal(requests.length,3);
});
test('Partial, cross-conference, oversized or duplicate text never reaches review',async()=>{
 for(const data of [
   {[c+'/transcripts']:{transcripts:[{...part(),state:'ENDED'}]}},
   {[c+'/transcripts']:{transcripts:[{...part(),name:'conferenceRecords/other/transcripts/first'}]}},
   {[part().name+'/entries?next']:{transcriptEntries:[entry('first','a',4)]}},
   {[part().name+'/entries?next']:429},
   {[part().name+'/entries']:{transcriptEntries:[entry('first','a',2,'a'.repeat(180001))]}},
   {[part().name+'/entries']:{transcriptEntries:[entry('first','a',700)]}},
   {[part().name+'/entries']:{transcriptEntries:[]}}
 ]){const {api}=fixture(data);await api.find(code);await assert.rejects(api.read(0))}
});
test('Credential-free import is company-confirmed and respects revoked permissions and stop',async()=>{
 const old={window:globalThis.window,document:globalThis.document};
 const fields={paste:{value:''},authorised:{checked:false},local:{value:'',files:[]},import:{disabled:true},progress:{}};
 const events={},panel={isConnected:true,open:true,closest:()=>null,remove(){this.isConnected=false},addEventListener(k,v){events[k]=v},
 querySelector:s=>fields[s.split('"')[1]]};
 globalThis.window=new EventTarget();globalThis.document={createElement:()=>panel};
 let granted=false;const delivered=[];
 try{
 const box=meet({root:{append(el){assert.equal(el,panel)}},esc:v=>v,company:'Fixture',allowed:()=>granted,onText:x=>delivered.push(x)});
 const click=()=>events.click({target:{closest:()=>({dataset:{m:'import'}})},stopPropagation(){}});
 fields.paste.value='00:00:09\nClient: Import after I agree.';
 fields.authorised.checked=true;click();assert.equal(delivered.length,0);
 granted=true;fields.authorised.checked=false;click();assert.equal(delivered.length,0);
 fields.authorised.checked=true;click();assert.deepEqual(delivered,['[00:00:09] Client: Import after I agree.']);assert.equal(box.dirty(),false);
 let finish;
 fields.local.files=[{name:'permitted.txt',size:50,arrayBuffer:()=>new Promise(r=>finish=r)}];
 fields.authorised.checked=true;click();box.stop();
 finish(new TextEncoder().encode('Discard this stale text.'));await new Promise(r=>setImmediate(r));assert.equal(delivered.length,1);
 }finally{Object.assign(globalThis,old)}
});
