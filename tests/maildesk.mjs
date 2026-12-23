import assert from 'node:assert/strict';
import {maildesk} from '../public/maildesk.js';
const events={},browser={querySelector:()=>null},results={},root={querySelector:s=>s==='#md-browser'?browser:results,setAttribute(){},removeAttribute(){},addEventListener(type,fn){events[type]=fn}};
const esc=(v)=>String(v??'').replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
let confirmations=0,redirect,problems=[],calls=[],consent='https://accounts.google.com.evil.example/sso';
globalThis.document={getElementById:()=>root};
globalThis.window={confirm:()=>{++confirmations;return true},location:{assign:u=>{redirect=u}},addEventListener(){}};
globalThis.FormData=class { constructor(f){this.f=f};get(k){return this.f[k]};has(k){return k in this.f} };
let data={operator:'Sam',admin:true,enabled:false,
 mailboxes:[{owner:'Sam',email:'sender@example.com',confirmed:true,connected:true,used:0,limit:15},{owner:'Neil',email:'new@example.com',confirmed:false,connected:false,used:0,limit:15}],
 candidates:[{id:'test',firm:'test-firm',name:'X <script> &',email:'company@example.com',owner:'Sam',reason:null,evidence:'https://company.example/'},{id:'review',firm:'two',name:'Review',email:'placeholder@example.com',owner:'Neil',reason:'Review required',evidence:'https://example.org/'},{id:'hold',firm:'three',name:'Blocked',email:'blocked@example.com',owner:'Sam',reason:'Suppressed',evidence:'javascript:alert(1)'}],
 messages:[{id:'draft',firm:'two',owner:'Neil',status:'draft',subject:'Question',body:'Sample body.'},{id:'approved',firm:'test-firm',owner:'Sam',status:'approved',email:'e@example.com',subject:'<script>alert(2)</script>',body:'<b>Hi</b>'},{id:'sent',firm:'three',status:'sent',task:'Call',gate:'Pending',owner:'Sam',subject:'Question'},{id:'reply',firm:'four',owner:'Sam',status:'replied',task:'Reply',snippet:'"<script src=spy>',subject:'Answer'}]};
let pending;
const db={
 rpc:async(name,{action_name,arg})=>{assert.equal(name,'aurel_trade_work');assert.equal(action_name,'mail');calls.push(arg);return pending||{data:arg.op==='status'?data:{ok:true}}},
 functions:{invoke:async(name,{body})=>{assert.equal(name,'aurel-trade-mail');calls.push(body);return {data:body.op==='connect'?{url:consent}:{ok:true}}}}
};
const m=maildesk({db,esc,notify:(msg,bad)=>{if(bad)problems.push(msg)}});
const click=async(md,mid)=>await events.click({target:{closest:()=>({dataset:{md,mid}})}});
const submit=async(mdForm,mid,more)=>await events.submit({preventDefault(){},target:{matches:()=>true,reportValidity:()=>true,dataset:{mdForm,mid},...more}});
const opCount=op=>calls.filter(c=>c.op===op).length;
await m.start();assert.match(root.innerHTML,/Sending paused/);assert.match(root.innerHTML,/First sign-in needed/);assert.equal((root.innerHTML.match(/data-md="connect"/g)||[]).length,1);
assert.match(results.innerHTML,/data-open-call="three"/);assert.match(results.innerHTML,/Pending/);assert.doesNotMatch(results.innerHTML,/<script/);assert.match(results.innerHTML,/Review reply/);
await click('done','reply');assert.equal(opCount('done'),1);
await click('tab','review');assert.match(results.innerHTML,/data-mid="approved" disabled/);assert.match(results.innerHTML,/Added automatically/);assert.doesNotMatch(results.innerHTML,/<script/);
await click('send','approved');assert.equal(opCount('send'),0);
await click('approve','draft');assert.equal(opCount('approve'),0);
await click('discard','draft');assert.equal(opCount('discard'),1);
assert.match(results.innerHTML,/data-nav="drafts"/);
await click('tab','contacts');assert.doesNotMatch(results.innerHTML,/data-md="check"|data-md="compose"/);
await submit('check','review',{basis:'consent',evidence:'https://example.org/',confirmed:'on',purpose_checked:'on',recipient_checked:'on'});assert.equal(opCount('verify'),0);
data.enabled=true;await m.start();
await click('tab','contacts');assert.doesNotMatch(results.innerHTML,/javascript:|<script/);assert.equal((results.innerHTML.match(/data-md="check"/g)||[]).length,1);assert.match(results.innerHTML,/https:\/\/example.org/);
await click('check','review');assert.match(browser.innerHTML,/Consent already documented/);
await submit('check','review',{basis:'consent',evidence:'https://example.org/',confirmed:'on'});assert.equal(opCount('verify'),0);
await submit('check','review',{basis:'consent',evidence:'http://example.org',confirmed:'on',purpose_checked:'on',recipient_checked:'on'});assert.equal(opCount('verify'),0);
await submit('check','review',{basis:'consent',evidence:'https://example.org/',confirmed:'on',purpose_checked:'on',recipient_checked:'on'});assert.equal(opCount('verify'),1);
await click('compose','test');assert.match(browser.innerHTML,/Prepare a draft/);
events.input({target:{closest:()=>true}});assert(m.hasChanges());
await submit('compose','test',{subject:'Test',body:'A proper message with at least thirty characters.'});assert(!m.hasChanges());assert.equal(opCount('draft'),1);
await click('connect');assert(!redirect);consent='https://accounts.google.com/o/oauth2/v2/auth?test=1';await click('connect');assert.equal(redirect,consent);
await click('sync');assert.equal(opCount('sync'),1);
data.enabled=true;data.mailboxes[0].used=15;await click('send','approved');assert.equal(opCount('send'),0);
data.mailboxes[0].used=14;await click('send','approved');assert.equal(opCount('send'),1);assert.equal(confirmations,3);
data.admin=false;data.operator='Neil';data.mailboxes=data.mailboxes.slice(1);data.candidates.push({id:'owner',firm:'four',name:'Assigned',owner:'Neil',email:'safe@example.com',reason:null,evidence:'https://secret.example.org'});
await m.start();await click('tab','contacts');assert.match(results.innerHTML,/safe@example.com/);assert.doesNotMatch(results.innerHTML,/placeholder@example|company@example|Source|secret.example|check"/);
await click('tab','review');assert.doesNotMatch(results.innerHTML,/data-md="approve"|data-md="send"/);
await click('approve','draft');assert.equal(opCount('approve'),0);
pending=Promise.resolve({error:{message:'oops'}});await m.start();assert.match(root.innerHTML,/Retry/);
let release;pending=new Promise(res=>release=res);const late=m.start();m.clear();root.innerHTML='out';release({data});await late;assert.equal(root.innerHTML,'out');
assert.equal(problems.length,2);
console.log('Mailbox UI mock tests passed. No live requests.');
