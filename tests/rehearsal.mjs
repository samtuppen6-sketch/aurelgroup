import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {scenario,demoDocument,marginExample,rehearsal,sampleBank} from '../public/rehearsal.js';
const config={fee:'3000',percent:'30',rate:'350',days:'4',extras:'100'};

test('Scenario figures and margin include the deposit once. Additional days can cause a loss.',()=>{
 const s=scenario(config);
 assert.equal(s.deposit,90000);assert.equal(s.price,300000);
 assert.deepEqual(marginExample(s,4),{cost:150000,profit:150000,percent:'50.0'});
 assert.deepEqual(marginExample(s,10),{cost:360000,profit:-60000,percent:'-20.0'});
 for(const [key,value] of [['percent',0],['percent','125'],['fee','1.05'],['fee','<script>'],['days','-2'],['extras',''],['rate','1e3']]){
  assert.throws(()=>scenario({...config,[key]:value}));
 }
});
test('Demo previews include visible warnings, persistent watermark and fictional payment reference',()=>{
 const s=scenario({...config,fee:'3111',percent:'23'});
 for(const kind of ['Proposal','Agreement','Invoice']){
   const html=demoDocument(kind,s);
   assert.match(html,/body:after\{content:"DEMO · VOID"/);
   assert.match(html,/DEMO · VOID · DO NOT SIGN OR PAY/);
   assert.match(html,/DEMO · Fictional supplier/);
   assert.doesNotMatch(html,/<script|href=|src=|<form|<input/);
   if(kind==='Invoice'){
    assert.match(html,/£715.53/);assert.match(html,/DEMO-VOID-001/);assert.match(html,/Do not pay/);
   }
 }
 assert.equal(s.pack.state,'Approved');
});
test('Synthetic bank CSV uses the same exact matching, duplicate and mismatch checks',()=>{
 const s=scenario(config);
 assert.deepEqual(sampleBank(s,'exact').matches,[{invoice:s.invoice.id,reference:'DEMO-TXN-01',posted:s.invoice.posted,amount:'900.00'}]);
 assert.equal(sampleBank(s,'wrong').skipped,1);assert.equal(sampleBank(s,'duplicate').skipped,2);
});
test('Rehearsal stays isolated through all pages, requires each check, and clears on teardown',()=>{
 const old=globalThis.window;globalThis.window=new EventTarget();
 const warnings=[],handlers={},fields=Object.fromEntries(Object.entries(config).map(([k,value])=>[k,{value}]));
 const frame={},output={};
 const panel={
  set innerHTML(v){this.html=v;fields.check={checked:false};fields.actual={value:4}},
  querySelector(k){if(k==='iframe')return frame;if(k==='[data-demo-results]')return output;return fields[k.split('"')[1]]},
  addEventListener(k,h){handlers[k]=h}
 };
 const root={querySelector:()=>panel,replaceChildren(){this.innerHTML=''}};
 const click=demo=>handlers.click({target:{closest:()=>({dataset:{demo}})}});
 const page=rehearsal({root,esc:String,notify:s=>warnings.push(s)});
 try{
  click('next');assert.match(panel.html,/sandbox=""/);assert.match(frame.srcdoc,/DEMO/);
  click('next');assert.equal(warnings.length,1);
  for(const t of ['Agreement','Deposit','Match']){
   fields.check.checked=true;click('next');assert.ok(panel.html.includes(' · '+t+'</span>'));
  }
  click('duplicate');assert.match(panel.html,/0 matched · 2 skipped/);
  click('exact');assert.match(panel.html,/1 matched · 0 skipped/);
  fields.check.checked=true;click('next');assert.match(output.textContent,/50.0%/);
  fields.actual.value='10';handlers.input({target:{dataset:{demoField:'actual'}}});assert.match(output.textContent,/loss/);
  click('reset');assert.match(panel.html,/1 of 6/);
  const code=readFileSync(new URL('../public/rehearsal.js',import.meta.url),'utf8');
  assert.doesNotMatch(code,/fetch\(|\.rpc\(|localStorage|sessionStorage|window\.open|printDocument|mailto:|tel:|\.invoke\(/);
 }finally{page.stop();globalThis.window=old}
 assert.equal(root.innerHTML,'');
});
