import {test} from 'node:test';
import assert from 'node:assert/strict';
import {printable,printDocument,matchPayments} from '../public/documents.js';
const id='cb8c4361-ab44-463f-9988-1162b209f894',deal='006ba3e4-2915-4aa4-916d-32a271c1d08b',entry='cbe90f14-81ed-4433-9c5d-1080d7323bd7';
const p={id,deal,version:3,state:'Approved',title:'Handover & checks',fee:6800.05,deposit:1000.07,monthly:200.14,valid_until:'2099-07-01',
 terms:{supplier:'Example Partnership\nUK',customer:'Fixture <Client>',scope:'One review',delivery:'Two weeks',criteria:'Signed checks',measure:'Logged hours',
 exclusions:'No hardware',terms:'Reviewed fixture terms\n</style><script>alert(1)</script>',billing:'Approved arrangements',internal:'private-field'},
 owner:'private-field',cost:'private-field',signature:'private-field'};
const signed={...p,state:'Signed',accepted:'2024-01-01',starts:'2024-01-05'};
const ref='AU2401CBE90F1481';
const invoice={id:entry,deal,kind:'Invoice',ref,posted:'2024-01-15',due:'2024-02-20',amount:1400.10,paid:150.05,link:null,
 detail:{pack:id,entry,supplier:p.terms.supplier,customer:p.terms.customer,reference:ref,category:'Project',supplied:'2024-01-10',description:'Initial work',
 instructions:'Bank transfer',notes:'private-field'}};
test('Proposal uses reviewed content and pence. Drafts do not expose acceptance fields or private fields',()=>{
 const html=printable('Proposal',p);
 assert.match(html,/AUREL GROUP/);assert.match(html,/Handover &amp; checks/);
 assert.match(html,/£5,799.98/);assert.match(html,/£200.14/);
 assert.match(html,/Reviewed fixture terms\n&lt;\/style&gt;/);
 assert.doesNotMatch(html,/<script|<iframe|<img|private-field|<Client>|src=|href=|Name and position/);
 assert.match(html,/default-src 'none'/);
 for(const state of ['Draft','Withdrawn']){
  const preview=printable('Agreement',{...p,state});
  assert.match(preview,/DRAFT/);assert.doesNotMatch(preview,/Name and position/);
 }
 assert.throws(()=>printable('Contract',p));assert.throws(()=>printable('Agreement',{...p,fee:1}));
});
test('Agreement only offers manual signatures when approval, expiry and envelope status allow',()=>{
 assert.equal(printable('Agreement',p).split('Name and position').length,3);
 for(const patch of [signed,{...p,envelope:'Envelope'},{...p,valid_until:'2020-01-01'}]){
   assert.doesNotMatch(printable('Agreement',patch),/Name and position|private-field/);
 }
 assert.match(printable('Agreement',signed),/Acceptance recorded/);
 assert.match(printable('Agreement',{...p,valid_until:'2020-01-01'}),/EXPIRED/);
});
test('Signed non-VAT invoice is scoped to a single frozen pack and includes exact invoice and outstanding amounts',()=>{
 const page=printable('Invoice',signed,invoice);
 for(const part of [ref,'£1,400.10','£150.05','£1,250.05','No VAT charged','10 January 2024','15 January 2024','20 February 2024','Bank transfer'])assert.ok(page.includes(part),part);
 assert.doesNotMatch(page,/private-field|Reviewed fixture|Two weeks/);
 assert.throws(()=>printable('Invoice',p,invoice));
 assert.throws(()=>printable('Invoice',signed,{...invoice,id:crypto.randomUUID()}));
 assert.throws(()=>printable('Invoice',signed,{...invoice,detail:{...invoice.detail,pack:crypto.randomUUID()}}));
 assert.throws(()=>printable('Invoice',signed,{...invoice,paid:1500}));
 const settled=printable('Invoice',signed,{...invoice,paid:1400.10});
 assert.match(settled,/Paid in full/);assert.doesNotMatch(settled,/Bank transfer/);
});
test('A blocked preview reports failure and a successful preview isolates the new document',()=>{
 const old=globalThis.window;
 try{
   globalThis.window={open:()=>null};assert.equal(printDocument('Proposal',p),false);
   const order=[],tab={document:{open(){order.push('open')},write(html){assert.equal(tab.opener,null);assert.match(html,/DOCTYPE html/i);order.push('write')},close(){order.push('close')}},
   focus(){order.push('focus')},print(){order.push('print')}};
   globalThis.window.open=(url,target)=>{assert.equal(url,'about:blank');assert.equal(target,'_blank');return tab};
   assert.equal(printDocument('Agreement',p),true);assert.deepEqual(order,['open','write','close','focus','print']);
 }finally{globalThis.window=old}
});
const csv=(...rows)=>'\uFEFF"Date",Reference,Amount,"Transaction ID"\r\n'+rows.join('\r\n')+'\r\n';
const line=(amount='1250.05',transaction='TX-123',date='29/02/2024',target=ref)=>[date,target,amount,transaction].join(',');
test('GBP and UK CSV formats, strict transaction identity and partial payment with integer arithmetic',()=>{
 const result=matchPayments(csv(line('"£1,250.05"')),[invoice]);
 assert.deepEqual(result,{matches:[{invoice:entry,amount:'1250.05',posted:'2024-02-29',reference:'TX-123'}],skipped:0});
 const partial=matchPayments(csv(line('GBP 900','P-01','2024-03-01'),line('350.05','P-02')),[invoice]);
 assert.equal(partial.matches.length,2);
 assert.equal(partial.matches[0].amount,'900.00');
});
test('No auto-matching duplicate, linked, invalid, ambiguous or excess receipts',()=>{
 for(const rows of [[line('900'),line('400','TX2')],[line('5'),line('5','tx-123')],[line('1'),line('2','TX-123','2024-03-01','other')]]){
   assert.deepEqual(matchPayments(csv(...rows),[invoice]),{matches:[],skipped:2});
 }
 for(const amount of ['-100','0','1250.06','9.004','£-12','1e2','"1,23,123"','"10,00"', '=13']){
   assert.equal(matchPayments(csv(line(amount)),[invoice]).matches.length,0);
 }
 for(const args of [['20','stripe:123'],['20','=sum(B2)'],['20','TX1','30/02/2024'],['20','TX1','2024-01-01'],['20','TX1','2099-01-01'],['20','TX1','2024-02-01',ref+'X']]){
   assert.equal(matchPayments(csv(line(...args)),[invoice]).matches.length,0);
 }
 for(const invoices of [[invoice,invoice],[{...invoice,paid:null}],[{...invoice,link:{state:'Open'}}],[{...invoice,detail:null}],[{...invoice,link:{state:'Expired'}}]]){
   assert.equal(matchPayments(csv(line()),invoices).matches.length,0);
 }
 for(const malformed of [csv(line(),'"unclosed'),'Ref,Date,Amount,Transaction ID\n'+line(),csv('Too,many,columns,in,this,row')]){
   const answer=matchPayments(malformed,[invoice]);assert.ok(answer.error);assert.equal(answer.matches.length,0);
 }
});
