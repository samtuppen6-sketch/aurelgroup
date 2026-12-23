import {voice} from './voice.js?v=con1';
import {bridge} from './bridge.js?v=con1';
import {meet} from './meet.js?v=con1';
import {compose,margin} from './brief.js?v=con1';

const labels={summary:'Summary',findings:'Evidence and impact',questions:'Open questions',solutions:'Options to check',price:'Internal pricing',nextSteps:'Next steps',followup:'Suggested follow-up'};
const london={timeZone:'Europe/London',day:'numeric',month:'short',year:'numeric'};
const date=value=>new Date(value).toLocaleDateString('en-GB',london);
const stamp=value=>new Date(value).toLocaleString('en-GB',{...london,hour:'2-digit',minute:'2-digit'});
const pounds=new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'});
const pages=['Brief & history','Call or import','Tasks & drafts'];
const kinds=['Action','Follow-up','Proposal'];
export function attention(f,today){
  if(f.due && f.due<=today)return [0,(f.due===today?'Due today':'Overdue')+' · '+date(f.due)];
  if(f.pending)return [1,'Notes to review · '+f.pending];
  if(f.drafts)return [2,'Drafts to review · '+f.drafts];
  if(f.needsAction)return [3,'Check next step'];
  if(f.due)return [4,'Due '+date(f.due)];
  return [5,f.approved?'Reviewed history':'No notes yet'];
}
export function queue(firms,today,query='',pending=false){
  const term=query.trim().toLowerCase();
  return firms.filter(f=>(!pending||attention(f,today)[0]<5)&&[f.name,f.reg,f.owner].some(s=>String(s||'').toLowerCase().includes(term)))
    .sort((a,b)=>attention(a,today)[0]-attention(b,today)[0]||
      (a.due||'').localeCompare(b.due||'')||(b.recent||'').localeCompare(a.recent||'')||a.name.localeCompare(b.name));
}
export function conversationDesk({root,db,esc,notify,initial}){
  const life=new AbortController(),opts={signal:life.signal};
  let directory,firm,history,page=0,busy=false,writing=false,editing=false,rec,phone,google,seq=0,limit=12,editor=null;
  const live=()=>!life.signal.aborted&&root.isConnected;
  const q=key=>root.querySelector('[data-c="'+key+'"]');
  const toast=(s,b)=>{if(live())notify(s,b)};
  const dirty=()=>!!(writing||editing||rec?.dirty()||phone?.dirty()||google?.dirty());
  const leave=()=>!writing&&(!dirty()||window.confirm('Leave this review and discard local edits? End any active call on the handset first.'));
  const off=()=>{
    google?.stop();google=null;phone?.stop();phone=null;
    const child=rec;rec=null;child?.stop();editor=null;editing=false;
  };
  const stop=()=>{if(life.signal.aborted)return;life.abort();off();directory=firm=history=null;root.replaceChildren()};
  const rpc=async arg=>{
    const {data,error}=await db.rpc('aurel_conversations',{arg});
    if(!live()||error||!data)throw Error('Unavailable');
    return data;
  };
  const button=(cmd,title,value='',primary=false)=>`<button class="btn ${primary?'primary':''}" type="button" data-cmd="${cmd}" data-value="${esc(value)}">${esc(title)}</button>`;
  const summary=n=>`${n.method} · logged ${stamp(n.recorded)} · ${n.author}`;
  const badge=f=>esc([f.reg,f.owner||'Unassigned',f.gate].join(' · '));
  const director=()=>directory.operator==='Sam';
  const approved=()=>history.notes.filter(n=>n.state==='Approved');
  function results(){
    const found=queue(directory.firms,directory.today,q('search').value,q('focus').checked);
    q('total').textContent=found.length+' '+(found.length===1?'company':'companies');
    q('list').innerHTML=found.slice(0,limit).map(f=>`<button class="cv-firm" type="button" data-cmd="open" data-value="${esc(f.firm)}"><span><b>${esc(f.name)}</b><small>${badge(f)}</small></span><span class="cv-tag">${esc(attention(f,directory.today)[1])} ›</span></button>`).join('')+
      (found.length>limit?button('more','Show more companies'):found.length?'':'<p>No companies match this view.</p>');
  }
  function home(){
    const {firms,today}=directory;
    const total=key=>firms.reduce((a,f)=>a+(f[key]||0),0);
    root.innerHTML=`<section class="cv-start stack">
      <div class="row ops-between"><div><div class="eyebrow">Private workspace · ${esc(directory.operator)}</div><h2>Pick up the conversation</h2></div>${button('reload','Refresh')}</div>
      <p>Review what was agreed, log a new conversation or prepare the next step. Drafts stay here for review. No messages go out.</p>
      <div class="cv-metrics">${[[firms.filter(f=>f.due&&f.due<=today).length,'Companies due'],[total('pending'),'Notes awaiting review'],[total('drafts'),'Drafts awaiting review'],[firms.filter(f=>f.needsAction).length,'Next steps to check']].map(([n,label])=>`<div><strong>${n}</strong>${label}</div>`).join('')}</div>
     </section><section class="panel stack v-review"><div class="row ops-between"><label class="cv-search">Find a company<input data-c="search" type="search" autocomplete="off" placeholder="Name, registration number or owner"></label>
     <label class="v-check"><input type="checkbox" data-c="focus">Only due or awaiting work</label></div><div class="row ops-between"><b data-c="total" role="status"></b><small>Due work and reviews appear first</small></div>
     <div data-c="list" class="cv-list"></div></section>`;
    limit=12;results();
  }
  async function open(id,tab=0,reload=false){
    off();const tag=++seq;busy=true;
    root.innerHTML='<section class="panel" role="status">Checking workspace access…</section>';
    try{
      if(!directory||reload)directory=await rpc({cmd:'list'});
      if(!live()||tag!==seq)return;
      firm=directory.firms.find(f=>f.firm===id);history=null;
      if(!firm){
        if(id)toast('This company is unavailable in your current review list.',true);
        home();return;
      }
      const data=await rpc({cmd:'history',firm:id});
      if(!live()||tag!==seq)return;
      if(data.firm!==id||data.operator!==directory.operator)throw Error();
      history=data;page=tab;render();
    }catch{
      if(!live()||tag!==seq)return;
      directory=history=firm=null;
      root.innerHTML='<section class="panel stack" role="alert">Unable to confirm access to this workspace. Check your login or refresh.'+button('reload','Try again')+'</section>';
    }finally{if(tag===seq)busy=false}
  }
  function note(n){
    const review=n.state==='Draft'&&director();
    return `<details class="cv-card"><summary>${esc(summary(n))} · ${esc(n.state)}</summary>
      <div class="stack">${Object.entries(labels).filter(([key])=>n.body[key]).map(([key,label])=>`<div><b>${label}</b><p class="ops-text">${esc(n.body[key])}</p></div>`).join('')}
      <small>Expires ${date(n.expires)}${n.reviewer?' · Reviewed by '+esc(n.reviewer):''}</small>
      ${review?`<label>Reason for your decision<textarea rows="2" data-reason maxlength="500" placeholder="Explain what you checked. Omit personal details."></textarea></label><div class="row">${button('approveNote','Approve note',n.id,true)}${button('discardNote','Discard note',n.id)}</div>`:''}</div></details>`;
  }
  function task(w){
    const refs=w.sources.map(id=>history.notes.find(n=>n.id===id)).filter(Boolean);
    const pending=['Draft','Open'].includes(w.state);
    return `<details class="cv-card" ${w.state==='Open'?'open':''}><summary>${esc(w.kind+' · '+w.state+' · '+w.author)}${w.due?' · Due '+date(w.due):' · '+date(w.created)}</summary>
      <div class="stack"><p class="ops-text">${esc(w.content)}</p><small>Source notes · ${esc(refs.map(summary).join(' / '))}<br>Expires ${date(w.expires)}${w.reviewer?' · Reviewed by '+esc(w.reviewer):''}</small>
      <div class="row">${w.state==='Open'?button('done','Mark done',w.id,true):''}${w.state==='Draft'&&director()?button('approve','Approve internally',w.id,true):''}${pending?button('discard','Discard',w.id):''}</div></div></details>`;
  }
  function brief(){
    const latest=approved()[0],drafts=history.notes.filter(n=>n.state==='Draft'),openTasks=history.work.filter(w=>w.state==='Open');
    return `<section class="panel stack v-review">
    <div class="row ops-between"><h3>Before your next conversation</h3>${button('tab','Log a conversation','1',true)}</div>
    ${latest?`<div class="cv-focus stack"><small>${esc(summary(latest))} · Approved</small>
     ${['summary','findings','questions','nextSteps'].filter(k=>latest.body[k]).map(k=>`<div><b>${labels[k]}</b><p class="ops-text">${esc(latest.body[k])}</p></div>`).join('')}
     <div class="row">${button('tab','Prepare next steps','2')}</div></div>`:'<p>No approved conversation yet. Start with authorised notes, a transcript or a recording.</p>'}
    ${openTasks.length?'<h3>Open actions</h3>'+openTasks.map(task).join(''):''}
    ${drafts.length?'<h3>Waiting for Sam’s review</h3>'+drafts.map(note).join(''):''}
    ${latest?'<h3>Approved conversations</h3>'+approved().map(note).join(''):''}
    <h3>Recent activity</h3>
    ${history.activity.map(a=>`<div class="ops-item"><div>${esc(a.label)}</div><small>${esc(a.who||'CRM')} · ${stamp(a.stamp)}</small></div>`).join('')||'<p>No activity recorded for this company.</p>'}
    </section>`;
  }
  function work(){
    return `<section class="panel stack v-review"><h3>Prepare from approved notes</h3>
    ${approved().length?`<p>Choose up to five notes. The most recent is selected first. Check earlier statements against later corrections. Each draft expires with its earliest source.</p>
    <fieldset data-c="sources"><legend>Conversations to use</legend>${approved().map((n,i)=>`<label class="v-check"><input type="checkbox" value="${esc(n.id)}" ${i?'':'checked'}><span>${esc(summary(n))}<br><small>${esc(n.body.summary.slice(0,220))}</small></span></label>`).join('')}</fieldset>
    <div class="row">${kinds.map(k=>button('make',k==='Action'?'Create task':'Draft '+k.toLowerCase(),k,k==='Action')).join('')}</div><div data-c="edit" class="stack" hidden></div>`:
      '<p>Sam needs to approve at least one conversation before you can create a task or draft.</p>'}
    <details class="cv-card"><summary>Internal fee calculator</summary><div class="stack"><p>Use your delivery costs and target gross margin. Figures stay in this tab and are excluded from draft wording.</p>
    <div class="grid">${['Delivery days','Cost per day (£)','Other direct costs (£)','Target gross margin (%)'].map((t,i)=>`<label>${t}<input type="text" inputmode="decimal" data-c="cost${i}" autocomplete="off"></label>`).join('')}</div>
    <output data-c="price">Enter all four figures. Use 0 if there are no other costs.</output></div></details>
    <h3>Saved tasks and drafts</h3>${history.work.map(task).join('')||'<p>No work saved yet.</p>'}</section>`;
  }
  function make(kind){
    const selected=new Set([...q('sources').querySelectorAll('input:checked')].map(el=>el.value));
    const notes=approved().filter(n=>selected.has(n.id));
    if(!notes.length||notes.length>5||notes.some(n=>Date.parse(n.expires)<=Date.now()))return toast('Select one to five unexpired approved notes.',true);
    const content=compose(kind,firm.name,notes);
    if(!content)return toast('Check the notes for objections or missing evidence before drafting.',true);
    if(editing&&!leave())return;
    editor={kind,id:crypto.randomUUID(),sources:notes.map(n=>n.id)};
    q('sources').disabled=true;editing=true;q('edit').hidden=false;
    q('edit').innerHTML=`<label>${esc(kind)} · internal review<textarea rows="11" maxlength="12000" data-c="body" autocomplete="off" spellcheck="false">${esc(content)}</textarea></label>
     ${kind==='Action'?`<label>Due date in the UK<input data-c="due" type="date" min="${esc(directory.today)}"></label>`:''}
     <label class="v-check"><input type="checkbox" data-c="checked">I checked the evidence and any corrections, removed sensitive details and confirmed there is no objection. Save for internal use only.</label>
     <div class="row">${button('save',kind==='Action'?'Save task':'Save draft','',true)}${button('cancel','Cancel')}</div>`;
    q('body').focus();
  }
  async function save(arg,tab){
    if(writing)return;
    writing=true;
    const id=firm.firm;
    try{
      const out=await rpc({...arg,firm:id});
      if(!out.ok)throw Error();
      if(!live())return;
      toast('Saved internally. Nothing was sent.');
      await open(id,tab,true);
    }catch{toast('Save unconfirmed. Check the date, sources and review status. Refresh before retrying.',true)}
    finally{writing=false}
  }
  function mount(){
    const area=q('page');
    area.innerHTML=`<section class="panel stack v-review"><div data-c="phone"></div>
     <div data-c="saved" class="cv-focus" hidden>Draft saved for review. ${button('refresh','Open updated history')}</div>
     <div data-c="record"></div></section>`;
    const company=firm.name,id=firm.firm;
    const resetMeet=()=>{
      google?.stop();google=null;
      if(!live()||!rec)return;
      const panel=q('record').querySelector('[data-v="capture"]');
      if(rec.canImport('Meet'))google=meet({root:panel,company,esc,notify:toast,allowed:()=>!!rec?.canImport('Meet'),onText:t=>rec?.importText(t)});
    };
    rec=voice({root:q('record'),company,esc,notify:toast,onReset:resetMeet,save:async fields=>{
      const r=await rpc({cmd:'note',firm:id,...fields});
      if(r.ok&&q('page')===area&&id===firm?.firm&&q('saved'))q('saved').hidden=false;
      return !!r.ok;
    }});
    const update=()=>{
      if(!rec?.canImport('Meet')){google?.stop();google=null}
      else if(!google)resetMeet();
    };
    q('record').addEventListener('input',update);
    q('record').addEventListener('change',update);
    phone=bridge({root:q('phone'),db,firm:id,esc,notify:toast,canImport:()=>!!rec?.canImport('Telephone'),onAudio:f=>rec?.importAudio(f)});
  }
  function render(){
    root.innerHTML=`<header class="panel stack"><div class="row ops-between">${button('home','‹ Companies')}<button type="button" data-profile-firm="${esc(firm.firm)}">Company profile</button><small>Internal review · No outreach</small></div>
     <div><h2>${esc(firm.name)}</h2><small>${badge(firm)}</small></div>
     <nav class="cv-tabs" aria-label="Conversation tools">${pages.map((t,i)=>`<button type="button" data-cmd="tab" data-value="${i}" aria-pressed="${i===page}">${t}</button>`).join('')}</nav></header><div data-c="page" class="stack"></div>`;
    if(page===1)mount();else q('page').innerHTML=page===0?brief():work();
  }
  root.addEventListener('input',e=>{
    const el=e.target,key=el.dataset.c||'';
    if(key==='search'||key==='focus'){limit=12;results()}
    if(el.hasAttribute('data-reason'))editing=true;
    if(key==='body'||key==='due')q('checked').checked=false;
    if(key.startsWith('cost')){
      const m=margin(...[0,1,2,3].map(i=>q('cost'+i).value));
      q('price').textContent=m?'Delivery cost '+pounds.format(m.cost)+' · Fee '+pounds.format(m.fee)+' · Gross profit '+pounds.format(m.profit):'Check all figures. Margin must be at least 0% and below 100%.';
    }
  },opts);
  root.addEventListener('click',async e=>{
    const b=e.target.closest('button[data-cmd]');
    if(!b||busy||writing||b.disabled)return;
    const cmd=b.dataset.cmd,value=b.dataset.value;
    if(cmd==='more'){limit+=30;results();return}
    if(cmd==='open'){await open(value);if(live())root.scrollIntoView?.({block:'start'});return}
    if(['home','reload','tab','refresh'].includes(cmd)){
      if(!leave())return;
      const target=cmd==='tab'||cmd==='refresh'?firm.firm:undefined;
      await open(target,cmd==='tab'?Number(value):0,true);return;
    }
    if(cmd==='make'){make(value);return}
    if(cmd==='cancel'){
      if(!leave())return;
      editing=false;editor=null;q('edit').replaceChildren();q('edit').hidden=true;q('sources').disabled=false;return;
    }
    if(cmd==='save'&&editor){
      const content=q('body').value.trim(),due=q('due')?.value||null;
      if(!q('checked').checked||content.length<5||content.length>12000)return toast('Review and confirm your draft first.',true);
      if(editor.kind==='Action'&&(!due||due<directory.today))return toast('Choose a due date from today onwards.',true);
      await save({...editor,cmd:'save',content,due,reviewed:true},2);return;
    }
    const id=value;
    if(['approveNote','discardNote'].includes(cmd)&&director()){
      const n=history.notes.find(row=>row.id===id&&row.state==='Draft');
      const why=b.closest('details').querySelector('[data-reason]').value.trim();
      if(!n||why.length<10||why.length>500)return toast('Give a reason of 10 to 500 characters.',true);
      const decision=cmd==='approveNote'?'Approved':'Discarded';
      if(window.confirm(decision==='Approved'?'Approve these notes for internal drafts and tasks?':'Permanently discard this note?'))
        await save({cmd:'note_review',decision,why,id,revision:n.revision},0);
    }
    if(['done','approve','discard'].includes(cmd)){
      if(!leave())return;
      const decision=({done:'Done',approve:'Approved',discard:'Discarded'})[cmd];
      if(window.confirm(({done:'Mark this internal task done?',approve:'Approve for internal use only?',discard:'Permanently discard this item?'})[cmd]))
        await save({cmd:'review',id,decision},page);
    }
  },opts);
  window.addEventListener('beforeunload',e=>{if(dirty()){e.preventDefault();e.returnValue=''}},opts);
  window.addEventListener('pagehide',stop,opts);
  void open(initial);
  return {dirty,stop};
}
