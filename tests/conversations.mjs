import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {queue,attention,conversationDesk} from '../public/conversations.js';
const today='2026-12-23';
test('Prioritise overdue work, due today, internal decisions, missing actions then upcoming dates',()=>{
  const firms=[{name:'Alpha',reg:'00101',owner:'Sam'},{name:'Echo',due:today},{name:'Bravo',drafts:2},{name:'Delta',due:'2026-12-27'},{name:'Charlie',pending:3},{name:'Golf',needsAction:true},{name:'Hotel',due:'2026-12-16',pending:3}];
  assert.deepEqual(queue(firms,today,'',true).map(f=>f.name),['Hotel','Echo','Charlie','Bravo','Golf','Delta']);
  assert.equal(queue(firms,today,'sam')[0].name,'Alpha');
  assert.equal(queue(firms,today,' 00101 ')[0].name,'Alpha');
  assert.equal(attention(firms[1],today)[1].slice(0,9),'Due today');
  assert.equal(firms[0].name,'Alpha');
});
test('Only a scoped review endpoint is used. The account list treats names and registration as data',async()=>{
 const old=globalThis.window;globalThis.window=new EventTarget();
 const list={},target={list,total:{},search:{value:''},focus:{checked:false}};
 const root={isConnected:true,addEventListener(){},replaceChildren(){},querySelector:s=>target[s.split('"')[1]]};
 const db={rpc:async(name,{arg})=>{
   assert.equal(name,'aurel_conversations');assert.deepEqual(arg,{cmd:'list'});
   return {data:{today,operator:'Neil',firms:[{name:'<script>fake</script>',reg:'<script>',firm:'1',gate:'Research hold'}]}};
 }};
 const desk=conversationDesk({root,db,esc:v=>String(v).replaceAll('<','&lt;')});
 try{
   await new Promise(r=>setImmediate(r));
   assert.match(list.innerHTML,/&lt;script/);assert.doesNotMatch(list.innerHTML,/<script>/);
   const source=readFileSync(new URL('../public/conversations.js',import.meta.url),'utf8');
   assert.doesNotMatch(source,/mailto:|tel:|localStorage|sessionStorage|\.from\(|\.insert\(|fetch\(|\.send\(/);
 }finally{desk.stop();globalThis.window=old}
});
