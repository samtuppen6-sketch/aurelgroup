import assert from 'node:assert/strict';
import {intelligence} from '../public/intelligence.js';
const root={innerHTML:'',querySelectorAll:()=>[]};
const handlers={},requests=[];
globalThis.document={addEventListener:(e,f)=>handlers[e]=f,getElementById:id=>id==='intel-root'?root:null,querySelectorAll:()=>[]};
const report={asof:'2026-12-21T20:00:00Z',totals:{inventory:510,original:386,resolved:229,reviewed:386,firms:1058,fit:727,phone:978,email:738,fit_paired:558,ready:0},pipeline:{},mix:{headcount:455},workers:[{label:'Accounts',jobname:'finance',active:true}],results:[{company_number:'007',legal_name:'<alert>',reasons:['headcount'],has_phone:true,has_email:false,evidence:[{source:'javascript:bad'}],people:[{name:'<officer>'}]}],hits:157};
const db={rpc:async (name,args)=>{assert.equal(name,'aurel_trade_work');assert.equal(args.action_name,'intelligence');requests.push(args.arg);return {data:report}}};
const view=intelligence({db,esc:s=>String(s??'').replaceAll('<','&lt;'),safeUrl:s=>s?.startsWith('https://')?s:'#',money:String});
const wait=()=>new Promise(r=>setTimeout(r,1));view.start();await wait();
assert.match(root.innerHTML,/0.85 months/);assert.match(root.innerHTML,/Review 157 remaining/);assert.match(root.innerHTML,/&lt;alert>/);assert.doesNotMatch(root.innerHTML,/javascript:bad|<officer>|NaN/);
const click=dataset=>handlers.click({target:{closest:()=>({dataset,hasAttribute:()=>false})}});
click({segment:'open'});await wait();assert.equal(requests.at(-1).segment,'open');
click({ipage:'20'});await wait();assert.equal(requests.at(-1).offset,20);
// Readiness views share the search and pager. A verified inbox alone cannot clear a call.
const readiness={fit_phone:83,screened:12,campaign_ready:3,email_published:40,email_verified:5,email_invalid:8,email_unverified:27,mx_ok:20,promoted:25,research_hold:20,original317:40,original317_total:40,need_phone:3,need_email:20};
Object.assign(report.totals,readiness);
report.outbound=true;report.sending=false;
Object.assign(report.results[0],{review_note:'<unsafe>',phone_url:'https://example.org/contact',email_url:'javascript:bad',email_check:'Mail routing only',last_lookup:'Today',route_role:'Director',search_links:[{label:'Business search',url:'https://example.org/search'},{label:'Bad link',url:'javascript:bad'},null]});
click({segment:'fit_phone'});await wait();
assert.match(root.innerHTML,/Phone on file/);assert.match(root.innerHTML,/40 of 40 reviewed/);
assert.match(root.innerHTML,/Sending paused/);assert.doesNotMatch(root.innerHTML,/Sending enabled|javascript:bad|<unsafe>|NaN|undefined/);
assert.match(root.innerHTML,/Business search/);assert.match(root.innerHTML,/Phone source/);
assert.match(root.innerHTML,/Mail routing only/);assert.match(root.innerHTML,/&lt;unsafe>/);
assert.doesNotMatch(root.innerHTML,/class="ipass">Campaign ready/);
for(const key of Object.keys(readiness).filter(k=>!['original317_total','need_phone','need_email'].includes(k))){
 assert.ok(root.innerHTML.includes('data-segment="'+key+'"'),key);
 click({segment:key});await wait();
 assert.equal(requests.at(-1).segment,key);assert.equal(requests.at(-1).offset,0);
}
report.results[0].campaign_ready=true;report.sending=true;
click({segment:'campaign_ready'});await wait();
assert.match(root.innerHTML,/class="ipass">Campaign ready/);
assert.match(root.innerHTML,/Sending enabled/);
report.totals.fit=0;report.results=[];report.hits=0;
click({segment:'ready'});await wait();
assert.match(root.innerHTML,/No companies match/);assert.doesNotMatch(root.innerHTML,/NaN|Infinity/);
view.clear();assert.doesNotMatch(view.render(),/alert>/);
db.rpc=async()=>({error:{message:'restricted'}});view.start();await wait();assert.match(root.innerHTML,/Retry/);view.clear();
console.log('Dashboard filters, inventory, escaped content, stale-state cleanup and failure recovery passed');
