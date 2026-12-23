import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compose,margin} from '../public/brief.js';

const name='Test Joinery';
const make=(body,recorded='2026-12-10',state='Approved')=>({body,state,recorded,method:'Telephone'});
const latest=make({
  summary:'Paper forms delay sign-off.',
  findings:'Two cases required a second visit.',
  questions:'Who checks the forms?',
  solutions:'Test a checklist on one job.',
  price:'£2,500 confidential',
  nextSteps:'Check the owner on Friday.',
  followup:'Thank you for explaining the form checks at Test Joinery. Who checks the forms?'
});
const earlier=make({summary:'Invoices on hold.',nextSteps:'Outdated task',solutions:'Old idea'},'2026-07-02');
const pending=make({summary:'Unverified speculation'},'2026-12-12','Pending');

test('Action and Proposal distinguish logged dates from events and limit earlier notes to context',()=>{
  const source=Object.freeze([earlier,pending,latest]);
  for(const kind of ['Action','Proposal']){
    const text=compose(kind,name,source);
    assert.match(text,/Test Joinery\nTelephone · logged 10 Dec 2026/);
    assert.ok(text.includes('Paper forms')&&text.indexOf('Invoices on hold')>text.indexOf('Paper forms'));
    assert.match(text,/Check the owner on Friday/);
    assert.doesNotMatch(text,/speculation|confidential|Outdated task|Old idea/);
    if(kind==='Proposal')assert.match(text,/Two cases[\s\S]+Test a checklist/);
    else assert.match(text,/Owner[\s\S]+Due date/);
  }
});
test('Follow-up prefers latest approved wording and excludes unsafe promises and internal rates',()=>{
  assert.equal(compose('Follow-up',name,[earlier,latest,pending]),latest.body.followup);
  const note=make({...latest.body,followup:"We'll do it for £100.",summary:'Our fee is 400 GBP.'});
  const text=compose('Follow-up',name,[note]);
  assert.match(text,/Test Joinery/);
  assert.match(text,/Who checks the forms\?/);
  assert.doesNotMatch(text,/£|100|GBP|400|confidential|do it/);
});
test('Empty, excessive or restricted selection cannot produce a draft',()=>{
  assert.equal(compose('Action',name,[pending]),'');
  assert.equal(compose('Email',name,[latest]),'');
  assert.equal(compose('Proposal',name,Array(6).fill(latest)),'');
  for(const phrase of ['Please stop', 'No consent', 'Do not e-mail', 'Please don’t call again','Opted out','No further marketing','Consent was revoked','Asked us not to contact them','Remove us from your list']){
    const hold=make({findings:phrase},'2026-01-01');
    for(const kind of ['Action','Follow-up','Proposal'])assert.equal(compose(kind,name,[latest,hold]),'',phrase);
  }
});
test('Target margin is on revenue. Fees round up to pennies, including decimal days and costs',()=>{
  assert.deepEqual(margin('2.5','300','50','20'),{cost:800,fee:1000,profit:200});
  assert.deepEqual(margin('.5','1.01','0','0'),{cost:.51,fee:.51,profit:0});
  assert.deepEqual(margin('1','100','0','30'),{cost:100,fee:142.86,profit:42.86});
  assert.deepEqual(margin(1,100,0,99.99),{cost:100,fee:1000000,profit:999900});
  for(const v of ['',null,NaN,Infinity,'-1','1e3','1.001','£1','99999999999999999','not a number',true]){
    for(let i=0;i<4;i++){const args=['1','500','0','20'];args[i]=v;assert.equal(margin(...args),null);}
  }
  assert.equal(margin('0','500','20','30'),null);
  assert.equal(margin('1','0','20','30'),null);
  assert.equal(margin('1','500','20','100'),null);
});
