// Personal delivery assignments and a separate director review queue.
const date=v=>new Date(v).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'Europe/London'});
const stamp=v=>new Date(v).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Europe/London'})+' UK';

export function splitTasks(d){
 if(!['Sam','Neil'].includes(d?.operator)||!Array.isArray(d.tasks)||!d.today)throw Error();
 const my=d.tasks.filter(t=>t.lead===d.operator);
 const byDue=(a,b)=>a.due.localeCompare(b.due)||a.position-b.position;
 const open=my.filter(t=>t.status==='Open'&&(!t.state||t.state==='Returned')).sort(byDue);
 const review=d.operator==='Sam'?d.tasks.filter(t=>t.state==='Pending'&&t.status==='Open').sort(byDue):[];
 const waiting=d.operator==='Neil'?my.filter(t=>t.status==='Open'&&t.state==='Pending').sort(byDue):[];
 const completed=my.filter(t=>t.state==='Approved'&&t.status==='Complete').sort(byDue);
 return {open,review,waiting,completed,late:open.filter(t=>t.due<d.today).length};
}

export function delivery({root,db,esc,notify}){
 const life=new AbortController(),opts={signal:life.signal};
 const live=()=>!life.signal.aborted&&root.isConnected;
 let data=null,busy=false,edited=false,active=null;
 const dirty=()=>edited||!!active&&busy;
 function stop(){life.abort();active=null;data=null;edited=false;root.replaceChildren()}
 const leave=()=>!busy&&(!edited||window.confirm('Discard unsaved delivery edits?'));
 const message=(s,bad=false)=>{if(live())notify(s,bad)};
 const btn=(key,label,style='')=>`<button type="button" data-delivery="${key}" class="${style}">${label}</button>`;
 const metric=(num,label)=>`<div class="ops-stat"><strong>${num}</strong><span>${label}</span></div>`;
 const text=(label,value)=>`<div><b>${label}</b><p class="ops-text">${esc(value||'Ask Sam for a delivery brief.')}</p></div>`;
 function card(t,group){
   const pending=group==='review',returned=t.state==='Returned';
   const label=pending?'Review '+t.lead+'’s work':returned?'Correction requested':t.blocked?'Waiting for baseline':t.state||'Open';
   return `<details data-job="${esc(t.id)}">
    <summary>${esc(t.company)} · ${esc(t.step)}<br><small>${esc(label)} · Due ${date(t.due)}${t.due<data.today&&t.status==='Open'?' · Past due':''}</small></summary>
    <div class="stack">
     <h3>${esc(t.title)}</h3>${text('Scope',t.scope)}${text('Acceptance criteria',t.criteria)}
     ${t.report?`<div class="ops-capacity"><b>${esc(t.lead)} · ${esc(t.hours)} hours · ${stamp(t.submitted)}</b><p class="ops-text">${esc(t.evidence)}</p></div>`:''}
     ${returned?text('Sam’s feedback',t.guidance):''}
     ${t.blocked?'<p class="warn">Record and approve the baseline before reporting a measured outcome.</p>':''}
     ${group==='open'&&!t.blocked?'<div>'+btn('submit',returned?'Revise submission':'Report completed work','primary')+'</div>':''}
     ${pending?'<div class="row">'+(!t.blocked?btn('approve','Approve and complete','primary'):'')+btn('return','Return for correction')+'</div>':''}
     <div data-delivery-editor hidden></div>
    </div></details>`;
 }
 function render(){
   const {open,review,waiting,completed,late}=splitTasks(data);
   const director=data.operator==='Sam';
   const section=(rows,group,title,empty)=>`<section class="panel stack"><h2>${title} · ${rows.length}</h2>${rows.map(t=>card(t,group)).join('')||'<p class="muted">'+empty+'</p>'}</section>`;
   root.innerHTML=`<div class="row ops-between"><div class="eyebrow">${esc(data.operator)} · ${date(data.today)}</div>${btn('refresh','Refresh')}</div>
    <header class="ops-banner"><div><div class="eyebrow">Signed projects</div><h2>My delivery</h2>
    <p>Record the work you completed and the time spent. Sam reviews each submission before it closes the task. No client messages or invoices are created here.</p></div></header>
    <div class="ops-stats">${metric(open.length,'My open tasks')}${metric(late,'Past due')}${metric(director?review.length:waiting.length,director?'To review':'With Sam')}${metric(completed.length,'Approved in 30 days')}</div>
    ${director?section(review,'review','Review submissions','No submissions are awaiting a decision.'):''}
    ${section(open,'open','My open tasks','No open tasks assigned to you on signed projects.')}
    ${!director&&waiting.length?section(waiting,'waiting','With Sam',''):''}
    ${completed.length?section(completed,'completed','My approved work · 30 days',''):''}`;
 }
 function unavailable(){
   active=null;edited=false;data=null;
   if(live())root.innerHTML='<section class="panel stack"><h2>Delivery unavailable</h2><p>Check your access and refresh to see current assignments.</p><div>'+btn('refresh','Try again')+'</div></section>';
 }
 async function load(){
   if(!live())return;
   active=null;edited=false;busy=true;data=null;
   root.innerHTML='<p role="status">Checking assignments…</p>';
   try{
     const r=await db.rpc('aurel_delivery',{arg:{cmd:'list'}});
     if(!live())return;
     if(r.error)throw Error();
     data=r.data;render();
   }catch{unavailable()}finally{busy=false}
 }
 function clearEditor(){
   if(active){active.area.replaceChildren();active.area.hidden=true}
   active=null;edited=false;
 }
 function edit(task,cmd,area){
   if(!leave())return;
   clearEditor();active={task,cmd,area};
   area.hidden=false;
   area.innerHTML=`<form class="stack" data-work>
    ${cmd==='submit'?`<label>Evidence of completion<textarea name="evidence" autocomplete="off" maxlength="1100" minlength="8" required>${esc(task.evidence||'')}</textarea></label>
     <label>Actual hours<input type="number" name="hours" required min="0" step="0.01" max="99999" value="${esc(task.hours??'')}"></label>`:
     '<label>What needs correcting?<textarea name="guidance" maxlength="600" minlength="8" required autocomplete="off"></textarea></label>'}
    <small>Use measurable results or a short internal reference. Omit customer details, financial terms, passwords and access links.</small>
    <div class="row"><button type="submit" class="primary">${cmd==='submit'?'Submit for review':'Return with feedback'}</button>${btn('cancel','Cancel')}</div>
   </form>`;
   area.querySelector('textarea')?.focus();
 }
 async function write(task,cmd,extra){
   if(!live()||!data||busy)return;
   if(cmd==='approve'&&!window.confirm('Approve the displayed evidence and hours for '+task.company+' and mark “'+task.step+'” complete? This can update the recorded baseline or outcome.'))return;
   if(cmd==='return'&&!window.confirm('Return this task to '+task.lead+' for correction?'))return;
   const arg={cmd,task:task.id,report:task.report||null,revision:task.revision,pack_revision:task.pack_revision,deal_revision:task.deal_revision,confirmed:true,...extra};
   busy=true;
   const controls=root.querySelectorAll('button,input,textarea');
   for(const c of controls)c.disabled=true;
   try{
     const r=await db.rpc('aurel_delivery',{arg});
     if(!live())return;
     if(r.error&&['42501','P0002','P0001'].includes(r.error.code)){
       unavailable();message('The assignment or review changed. Refresh to check the current record.',true);return;
     }
     if(r.error||r.data?.ok!==true)throw Error();
     message(({approve:'Task completed with the reviewed evidence.',submit:'Submitted to Sam for internal review.',return:'Returned for correction.'})[cmd]);
     await load();
   }catch{message('Save unconfirmed. Copy any edits and refresh before trying again.',true)}
   finally{busy=false;for(const c of controls)c.disabled=false}
 }
 root.addEventListener('click',async e=>{
   const b=e.target.closest('[data-delivery]');if(!b||busy)return;
   const cmd=b.dataset.delivery;
   if(cmd==='refresh'){if(leave())await load();return}
   if(cmd==='cancel'){if(leave())clearEditor();return}
   if(!data)return;
   const row=b.closest('[data-job]'),id=row?.dataset.job;
   const all=splitTasks(data);
   const t=(cmd==='submit'?all.open:all.review).find(r=>r.id===id);
   if(!t||(!['submit','approve','return'].includes(cmd))||(cmd!=='return'&&t.blocked))return;
   if(cmd==='approve'){if(leave()){clearEditor();await write(t,cmd,{})}return}
   edit(t,cmd,row.querySelector('[data-delivery-editor]'));
 },opts);
 root.addEventListener('input',e=>{if(e.target.closest('form[data-work]'))edited=true},opts);
 root.addEventListener('submit',async e=>{
   const f=e.target.closest('form[data-work]');if(!f)return;e.preventDefault();
   if(busy||!active||!active.area.contains(f))return;
   const {cmd,task}=active;
   if(cmd==='return'){
     const guidance=f.elements.guidance.value.trim();
     if(guidance.length<8||guidance.length>600)return message('Give 8 to 600 characters of feedback.',true);
     await write(task,cmd,{guidance});
   }else{
     const evidence=f.elements.evidence.value.trim(),hours=f.elements.hours.value.trim();
     if(evidence.length<8||evidence.length>1100||!/^\d{1,5}(?:\.\d{1,2})?$/.test(hours)||Number(hours)>99999)
       return message('Give 8 to 1,100 characters of evidence and your actual hours to two decimal places.',true);
     await write(task,cmd,{evidence,hours:Number(hours)});
   }
 },opts);
 window.addEventListener('beforeunload',e=>{if(dirty()){e.preventDefault();e.returnValue=''}},opts);
 window.addEventListener('pagehide',stop,opts);
 void load();
 return {dirty,stop};
}
