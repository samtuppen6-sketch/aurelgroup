import {test} from 'node:test';
import assert from 'node:assert/strict';
import {comparisons,evidenceState,profile,ranked,questions} from '../public/profile.js';
const today='2026-12-23',source='https://example.com/review';
const firm={name:'Example',firm:'A',owner:'Neil',reg:'NI1234',alias:'Example Supplies'};
const signed={kind:'Supplier · signed',status:'Accepted',source,published:'2026-12-10',review_after:'2026-12-25'};
test('Term, publication, source and current review are separate checks',()=>{
 assert.equal(evidenceState(signed,today),'Reviewed evidence');
 for(const patch of [{status:'Pending'},{status:'Rejected'},{published:null},{published:'2027-01-01'},{review_after:'2026-12-22'},
    {ending:'2026-12-01'},{ending:'yesterday'},{source:'javascript:evil()'},{kind:'Employer to check',published:'2026-11-01'}]){
   assert.notEqual(evidenceState({...signed,...patch},today),'Reviewed evidence');
 }
});
test('A current task and expired intelligence take priority over unresolved, recent and parked firms',()=>{
 const rows=[{...firm,name:'P',review:'Park',reviewAfter:'2027-01-15',pending:1,latest:today},
  {...firm,name:'B',pending:1,latest:today},{...firm,name:'R',expired:1},{...firm,name:'U',due:today},
  {...firm,name:'A',cohort:'A'},{...firm,name:'D',alias:'Test Works',pending:2,latest:'2026-04-10'}];
 assert.deepEqual(ranked(rows,today).map(f=>f.name),['U','R','A','B','D','P']);
 assert.deepEqual(ranked(rows,today,'test works','pending').map(f=>f.name),['D']);
 assert.equal(ranked(rows,today,'ni1234','due').length,2);
 assert.equal(rows[0].name,'P');
});
test('Use only comparable evidence for the current figures. No percentage from a zero base',()=>{
 const d={staff:21,turnover:5000,today,comparison:{date:'2025-12-31',prior:'2024-12-31',source,staff:21,priorStaff:20,turnover:5000,priorTurnover:0}};
 const items=comparisons(d);
 assert.match(items[0],/5.0%/);assert.doesNotMatch(items[1],/%|Infinity/);
 assert.equal(comparisons({...d,staff:22}).length,1);
 for(const p of [{source:'data:,fake'},{date:'2028-01-01'},{prior:'2026-01-01'}])assert.deepEqual(comparisons({...d,comparison:{...d.comparison,...p}}),[]);
});
test('Questions distinguish a framework place from a completed call-off. Older evidence prompts no inference',()=>{
 const d={today,timeline:[],jobs:[],operations:[],current:firm,signals:[{...signed,kind:'Supplier · framework'}]};
 assert.match(questions(d).join(' '),/called off/);
 d.signals[0].ending='2026-11-01';
 assert.doesNotMatch(questions(d).join(' '),/called off/);
});
test('Per-company access is freshly checked. Escape source text and remove stale history on denial',async()=>{
 const old=globalThis.window;globalThis.window=new EventTarget();
 const root={isConnected:true,handlers:{},addEventListener(type,fn){this.handlers[type]=fn},replaceChildren(){this.innerHTML=''}};
 const d={operator:'Neil',today,current:{...firm,name:'<script>do not render</script>'},website:'javascript:evil()',timeline:[{stamp:today,label:'Meet',note:'Approved summary'}],jobs:[],operations:[],aliases:[],signals:[signed]};
 const log=[];
 const db={async rpc(name,{arg}){assert.equal(name,'aurel_firm_profile');log.push(arg);return {data:d}}};
 const esc=v=>String(v??'').replaceAll('<','&lt;').replaceAll('"','&quot;');
 const page=profile({root,db,esc,initial:'A'});
 const tick=()=>new Promise(r=>setImmediate(r));
 try{
  await tick();
  assert.deepEqual(log,[{cmd:'detail',firm:'A'}]);
  assert.doesNotMatch(root.innerHTML,/<script>|javascript:/);assert.match(root.innerHTML,/Approved summary/);
  assert.match(root.innerHTML,/data-talk-firm="A"/);
  d.current.owner='Sam';
  root.handlers.click({target:{closest:()=>({dataset:{pick:'firm',id:'A'}})}});
  await tick();
  assert.equal(log.length,2);
  assert.doesNotMatch(root.innerHTML,/Approved summary/);assert.match(root.innerHTML,/Unable to verify/);
 }finally{page.stop();globalThis.window=old}
 assert.equal(root.innerHTML,'');
});
