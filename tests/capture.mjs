// Synthetic DOM for the data attributes and event bubbling used by the capture panel.
// No browser, Google account, provider, audio device or network is used.
import test from 'node:test';
import assert from 'node:assert/strict';
import {conversationDesk} from '../public/conversations.js';

class Control {
  constructor(tag='main',attrs=''){
    this.tag=tag;this.children=[];this.listeners=[];this.value=(attrs.match(/\bvalue="([^"]*)"/)||[])[1]||'';this.files=[];
    this.dataset=Object.fromEntries([...attrs.matchAll(/data-(\w+)="([^"]*)"/g)].map(([,k,v])=>[k,v]));
    for(const key of ['checked','disabled','hidden','open'])this[key]=attrs.split(/\s+/).includes(key);
  }
  get isConnected(){return this.tag==='main'||!!this.parent?.isConnected}
  append(el){el.parent=this;this.children.push(el)}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);this.parent=null}
  replaceChildren(){for(const el of this.children)el.parent=null;this.children=[]}
  set innerHTML(html){
    this.replaceChildren();
    const stack=[this];
    for(const [,end,tag,attrs] of html.matchAll(/<(\/?)([a-z][a-z0-9]*)([^>]*)>/g)){
      if(end){stack.pop();continue}
      const el=new Control(tag,attrs);
      stack.at(-1).append(el);
      if(!['input','br','hr'].includes(tag))stack.push(el);
    }
  }
  hasAttribute(name){return name.slice(5) in this.dataset}
  matches(s){
    if(s==='input:checked')return this.tag==='input'&&this.checked;
    if(s==='fieldset[disabled]')return this.tag==='fieldset'&&this.disabled;
    const [,tag,key,value]=s.match(/^(\w*)(?:\[data-(\w+)(?:="([^"]+)")?\])?$/);
    return (!tag||tag===this.tag)&&(!key||key in this.dataset&&(!value||this.dataset[key]===value));
  }
  closest(s){return this.matches(s)?this:this.parent?.closest(s)}
  querySelectorAll(s){return this.children.flatMap(ch=>[...(ch.matches(s)?[ch]:[]),...ch.querySelectorAll(s)])}
  querySelector(s){return this.querySelectorAll(s)[0]}
  addEventListener(type,fn,opts){this.listeners.push({type,fn,signal:opts?.signal})}
  emit(type){
    const event={target:this,stopPropagation(){this.stopped=true}};
    const pending=[];
    for(let node=this;node&&!event.stopped;node=node.parent){
      for(const h of node.listeners)if(h.type===type&&!h.signal?.aborted)pending.push(h.fn(event));
    }
    return Promise.all(pending);
  }
  edit(value){this[typeof value==='boolean'?'checked':'value']=value;return this.emit('input')}
  focus(){} pause(){} load(){} removeAttribute(){}
}

test('Conversations loads Meet into the right company, abandons revoked imports and only saves reviewed notes',async()=>{
  const root=new Control(),events=[],calls=[],firm='example-A',operator='Neil';
  const db={
    async rpc(name,{arg}){
      assert.equal(name,'aurel_conversations');events.push(arg);
      if(arg.cmd==='list')return {data:{operator,today:'2026-12-23',firms:[{firm,name:'Example company'}]}};
      if(arg.cmd==='history')return {data:{operator,firm,notes:[],activity:[],work:[]}};
      return {data:{ok:arg.cmd==='note'}};
    },
    functions:{async invoke(name,{body}){calls.push({name,...body});return {data:{enabled:false}}}}
  };
  const old={window:globalThis.window,document:globalThis.document,confirm:globalThis.confirm};
  globalThis.window=Object.assign(new EventTarget(),{confirm:()=>true});
  globalThis.confirm=()=>true;
  globalThis.document={createElement:tag=>new Control(tag)};
  const tick=()=>new Promise(r=>setImmediate(r));
  const v=k=>root.querySelector('[data-v="'+k+'"]'),m=k=>root.querySelector('[data-m="'+k+'"]');
  let desk;
  try{
    desk=conversationDesk({root,db,initial:firm,esc:String,notify(){}});
    await tick();
    await root.querySelector('[data-value="1"]').emit('click');
    await tick();
    assert.deepEqual(calls,[{name:'aurel-voice-bridge',firm,cmd:'status'}]);
    await v('method').edit('Meet');
    await v('mode').edit('audio');
    await v('basis').edit('Authorised training fixture for internal review.');
    await v('notice').edit(true);
    assert.equal(m('paste'),undefined);
    await v('consent').edit(true);
    const panel=m('paste').closest('details');panel.open=true;
    let finish;
    m('local').files=[{name:'internal.txt',size:20,arrayBuffer:()=>new Promise(r=>finish=r)}];
    await m('local').emit('change');await m('authorised').edit(true);
    await m('import').emit('click');
    await v('consent').edit(false);
    assert.equal(panel.isConnected,false);
    finish(new TextEncoder().encode('Abandoned text.'));
    await tick();
    assert.equal(v('text').value,'');
    await v('consent').edit(true);
    m('paste').closest('details').open=true;
    await m('paste').edit('00:01:21\nCustomer: The unedited private source.');
    assert.equal(m('import').disabled,true);
    await m('authorised').edit(true);
    assert.equal(m('import').disabled,false);
    await m('import').emit('click');
    assert.equal(v('text').value,'[00:01:21] Customer: The unedited private source.');
    assert.equal(m('paste').value,'');
    assert.equal(desk.dirty(),true);
    await v('summary').edit('First internal draft.');
    await v('reviewed').edit(true);
    await v('summary').edit('Revised internal draft.');
    assert.equal(v('save').disabled,true);
    assert.deepEqual(events.map(x=>x.cmd),['list','history','list','history']);
    await v('reviewed').edit(true);
    assert.equal(v('save').disabled,false);
    await v('save').emit('click');
    const note=events.at(-1);
    assert.equal(note.cmd,'note');assert.equal(note.firm,firm);assert.equal(note.method,'Meet');
    assert.equal(note.body.summary,'Revised internal draft.');
    assert.equal(note.permitted&&note.reviewed,true);
    assert.doesNotMatch(JSON.stringify(events),/private source|Abandoned text/);
    assert.equal(v('text').value,'');assert.equal(m('paste'),undefined);
    assert.equal(desk.dirty(),false);
    assert.equal(root.querySelector('[data-c="saved"]').hidden,false);
    assert.equal(calls.length,1);
  }finally{desk?.stop();Object.assign(globalThis,old)}
});

test('Reviewed source IDs travel with each task and draft. A failed save retains edits and revoked access clears the firm',async()=>{
 const root=new Control(),log=[],alerts=[],operator='Sam',firm='example-B';
 const note={id:'one',method:'Meet',state:'Approved',author:operator,expires:'2099-12-15',recorded:'2026-12-01',body:{summary:'A slow handover'}};
 const fixture={operator,firm,notes:[note,{...note,id:'two',state:'Draft'}],activity:[],work:[]};
 let denied=false,fail=true;
 const db={rpc:async(name,{arg})=>{
   assert.equal(name,'aurel_conversations');log.push(arg);
   if(denied)return {error:{message:'private'}};
   if(arg.cmd==='list')return {data:{operator,today:'2026-12-23',firms:[{name:'Fixture',firm}]}};
   if(arg.cmd==='history')return {data:fixture};
   if(arg.cmd==='save'&&fail)return {error:{message:'internal details'}};
   return {data:{ok:arg.cmd==='save'}};
 }};
 const old=globalThis.window;
 globalThis.window=Object.assign(new EventTarget(),{confirm:()=>true});
 const q=k=>root.querySelector('[data-c="'+k+'"]');
 const click=async(k,v)=>root.querySelectorAll('[data-cmd="'+k+'"]').find(x=>!v||x.dataset.value===v).emit('click');
 const desk=conversationDesk({root,db,initial:firm,esc:String,notify:s=>alerts.push(s)});
 try{
   await new Promise(r=>setImmediate(r));
   await click('tab','2');
   for(const kind of ['Action','Follow-up','Proposal']){
     assert.equal(q('sources').querySelectorAll('input').length,1);
     await click('make',kind);
     assert.equal(q('sources').disabled,true);
     await q('checked').edit(true);await q('body').edit('Review the handover and evidence.');
     assert.equal(q('checked').checked,false);
     if(kind==='Action')await q('due').edit('2026-12-24');
     await q('checked').edit(true);
     if(fail){
       await click('save');assert.equal(desk.dirty(),true);assert.match(q('body').value,/handover/);
       assert.doesNotMatch(alerts.at(-1),/internal details/);fail=false;
     }
     await click('save');
     const a=log.filter(x=>x.cmd==='save').at(-1);
     assert.equal(a.kind,kind);assert.deepEqual(a.sources,['one']);assert.equal(a.firm,firm);
     assert.equal(a.due,kind==='Action'?'2026-12-24':null);
     assert.equal(desk.dirty(),false);
   }
   denied=true;await click('tab','0');
   assert.equal(q('sources'),undefined);assert.equal(q('page'),undefined);
   assert.deepEqual([...new Set(log.map(x=>x.cmd))],['list','history','save']);
 }finally{desk.stop();globalThis.window=old}
});
