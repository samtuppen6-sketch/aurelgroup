// Aurel Sales Pro · exact-copy review. The server checks eligibility and holds before approving any delivery.
export async function render(root,{api,me,toast,openFirm}){
 const admin=me==='Sam'
 const el=(tag,cls='',value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!=null)n.textContent=value;return n}
 const row=()=>el('div','row'), stack=()=>el('div','stack'), panel=()=>el('section','panel stack')
 const small=(s)=>el('p','muted',s), pill=s=>el('span','pill',s)
 const btn=(s,fn,cls='')=>{const b=el('button',cls,s);b.type='button';b.addEventListener('click',fn);return b}
 const field=(s,n)=>{const l=el('label','stack');l.append(el('span','',s),n);return l}
 const textInput=(type,value='')=>{const e=el('input');e.type=type;e.value=value;return e}
 const area=(s)=>{const e=el('textarea');e.rows=8;e.value=s||'';e.maxLength=3800;return e}
 const choice=(pairs)=>{const select=el('select');for(const [id,label] of pairs){const op=el('option','',label);op.value=id;select.append(op)}return select}
 const wrap=(node)=>{node.style.whiteSpace='pre-wrap';node.style.overflowWrap='anywhere';return node}
 const check=(message)=>{const control=textInput('checkbox'),label=el('label','row');control.style.width='auto';label.append(control,el('span','',message));return [control,label]}
 const link=(target,name)=>{try{const u=new URL(target);if(u.protocol!=='https:'||u.username||u.password)throw Error();const a=el('a','',name);a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';return a}catch{return small('Source needs review')}}
 const suffix=owner=>'\n\nHow we use business contact details and your rights\nhttps://aurelgroup.ai/legal/privacy\n\n'+(owner==='Sam'?'Sam Tuppen':'Neil Scanlan')+'\nAurel Group\nIf you would prefer no further emails, please reply and let me know.'
 const view=stack();root.replaceChildren(view);view.append(small('Loading review copies…'))
 let data,filter='all',term='',active='',dirty=false,busy=false
 const alive=()=>root.contains(view)
 const leave=()=>!dirty||window.confirm('Discard unsaved changes to this draft?')
 const change=async (arg,note,button)=>{
  if(busy)return
  busy=true;button.disabled=true
  try{await api(arg);dirty=false;toast(note);await refresh()}catch(e){toast(e.message||'Could not save. Refresh before trying again.')}
  finally{busy=false;button.disabled=false}
 }
 const guard=(label,fn,cls='')=>{const b=btn(label,()=>fn(b),cls);return b}
 function taskCard(t){
  const box=panel(),top=row();top.append(pill(t.task),el('strong','',t.name),pill(t.owner))
  box.append(top,wrap(small(t.recipient)),wrap(el('strong','',t.subject)))
  const exact=el('details');exact.append(el('summary','','View final email'),wrap(el('p','',t.preview)));box.append(exact)
  if(t.automatic===true)top.append(pill('Automatic sequence'))
  if(t.auto_note)box.append(wrap(small(t.auto_note)))
  if(t.issue)box.append(el('p','warn',t.issue))
  if(t.due_at)box.append(small('Review due '+new Date(t.due_at).toLocaleString('en-GB',{timeZone:'Europe/London'})+' UK time'))
  const checked=check('I checked the inbox, other conversations and calendar for responses, bookings and objections.')
  const act=(name,op,note,extra=()=>({}),cls='')=>guard(name,b=>{
    if(!checked[0].checked){toast('Check the inbox and calendar first.');return}
    if(op==='approve'&&!window.confirm('Approve the exact recipient, subject and copy shown for manual sending? The mailbox owner must send this email.'))return
    if(op==='approve_auto'){
     if(data.held!==false||!admin||t.automatic===true||!t.approval||t.auto_allowed!==true)return
     const sequence=t.is_followup?'one follow-up within 24 hours':'the first email within 24 hours and one follow-up after 72 hours if unanswered'
     if(!window.confirm('Approve automatic delivery to '+t.recipient+' from '+t.owner+'’s mailbox?\n\nThis approves '+sequence+', during UK working hours and subject to final checks.\n\nConfirm the exact copy and that you checked the inbox, other conversations and calendar for replies, bookings and objections.'))return
    }
    change({id:t.id,op,confirmed:true,checked_inbox_calendar:true,...extra()},note,b)
  },cls)
  if(!data.held&&t.automatic!==true&&t.task==='Review follow-up'){
   const sub=textInput('text',t.follow_subject),copy=area(t.follow_body),preview=wrap(small(''))
   sub.maxLength=150;const sync=()=>preview.textContent=copy.value.trim()+suffix(t.owner);sync();copy.oninput=sync
   box.append(field('Follow-up subject',sub),field('Follow-up copy',copy),preview,checked[1])
   const choices=row();choices.append(act('Create review draft','follow','Draft ready for separate approval.',()=>({subject:sub.value,body:copy.value}),'primary'),act('Choose call review instead','call','Call subject to screening and release.'));box.append(choices)
  } else if(!data.held&&admin&&['draft','approved'].includes(t.status)){
   box.append(checked[1])
   if(t.automatic!==true){
    if(t.approval){
     box.append(wrap(el('p','',t.preview)),act('Approve for manual sending','approve','Approved for separate manual action.',()=>({approval:t.approval}),'primary'))
     if(data.held===false&&t.auto_allowed===true&&t.recipient&&t.subject&&t.preview&&
        (t.is_followup===true||t.is_followup===false&&t.follow_subject?.trim()&&t.follow_body?.trim())){
      const child=t.is_followup
      const auto=el('details')
      auto.append(el('summary','',child?'Review automatic delivery of this follow-up':'Review automatic delivery of both emails'))
      auto.append(small('Delivery is limited to UK working hours. Approval for this '+(child?'follow-up':'first email')+' expires after 24 hours.'))
      if(!child)auto.append(small('One follow-up can go out after 72 hours, in the next working window, if there is no response and the evidence is unchanged.'),
       wrap(el('strong','',t.follow_subject)),wrap(el('p','',t.follow_body+suffix(t.owner))))
      auto.append(small('Pause the sequence if you see a reply, booking or objection in another conversation.'),
       act(child?'Approve automatic follow-up':'Approve both for automatic delivery','approve_auto','Automatic delivery approved, subject to final checks.',()=>({approval:t.approval,follow_subject:child?null:t.follow_subject,follow_body:child?null:t.follow_body})))
      box.append(auto)
     }
    }else if(t.status==='draft')box.append(small('Refresh the evidence and reply checks before approving.'))
   }
   box.append(act('Discard unsent draft','discard','Draft discarded.'))
  }
  const stop=row(),why=choice(['Booking','Fresh reply','Out of office','Manual stop','Different contact'].map(v=>[v,v]))
  stop.append(field('Pause reason',why),guard('Pause follow-up',b=>change({id:t.id,op:'pause',reason:why.value},'Follow-up paused.',b)))
  box.append(stop,small('Record objections on the company record immediately. A pause alone does not record an opt-out.'),btn('Open company',()=>openFirm(t.firm)))
  return box
 }
 function editor(r){
  const box=panel(),heading=row();heading.append(pill(r.owner),pill(r.stage),pill(r.route));box.append(heading,el('h3','',r.name))
  if(r.reason)box.append(el('p','warn',r.reason))
  const options=[[r.contact,r.recipient]];if(r.alternative_contact)options.push([r.alternative_contact,r.alternative])
  const route=choice(options);route.value=r.selected;const sub=textInput('text',r.subject),msg=area(r.body),preview=wrap(el('p'))
  sub.maxLength=150
  const original=el('details')
  original.append(el('summary','','Original office or direct copy'),wrap(small(r.recipient)),wrap(el('strong','',r.original_subject)),wrap(el('p','',r.original_body)))
  if(r.source)original.append(link(r.source,'Original source'))
  box.append(original)
  if(r.alternative){
   const alternate=el('details');alternate.open=!!r.decide
   alternate.append(el('summary','','Named alternative'),wrap(small(r.alternative)),wrap(small(r.caution)),wrap(el('strong','',r.alternative_subject)),wrap(el('p','',r.alternative_body)))
   if(r.alternative_source)alternate.append(link(r.alternative_source,'Published source'))
   box.append(alternate)
  }
  const editable=admin&&['Held preview','Reviewed copy'].includes(r.stage)
  if(!editable){
   box.append(wrap(small(r.selected_email)),el('strong','',r.subject),wrap(el('p','',r.preview)),small('Recipient changes and approval are reserved for Sam.'))
  } else {
   const [confirm,caption]=check('I have checked this recipient and copy. Save only a held revision.')
   const action=guard('Save held revision',b=>{
    if(!confirm.checked||!sub.value.trim()||!msg.value.trim()){toast('Check the recipient, subject and copy before saving.');return}
    change({op:'save',id:r.id,revision:r.revision,contact:route.value,subject:sub.value,body:msg.value,confirmed:true},'Held revision saved. Nothing sent or approved.',b)
   },'primary')
   const cache=new Map()
   let current=r.selected
   const update=()=>{preview.textContent=msg.value.trim()+suffix(r.owner);confirm.checked=false;dirty=true}
   route.onchange=()=>{
    cache.set(current,[sub.value,msg.value]);current=route.value
    const pair=cache.get(current)||(current===r.contact?[r.original_subject,r.original_body]:[r.alternative_subject,r.alternative_body])
    sub.value=pair[0];msg.value=pair[1];update()
   }
   sub.oninput=msg.oninput=update
   preview.textContent=r.preview
   const final=el('details');final.append(el('summary','','Final copy with privacy notice and opt-out'),preview)
   box.append(field('Choose recipient',route),small('Changing the route loads its matching copy. Check the source and purpose before use.'),field('Subject',sub),field('Message, without a signature or footer',msg),final,caption,action)
   if(!data.held&&r.stage==='Reviewed copy'){
    const a={id:r.id,revision:r.revision,contact:r.selected,confirmed:true}
    if(r.reason==='Review required'){
     const evidence=textInput('url',r.selected===r.contact?r.source:r.alternative_source)
     const basis=choice([['','Choose basis'],['legitimate_interest','Corporate business contact'],['consent','Recorded consent']])
     const rec=check('Current mailbox, business user and evidence independently verified.'),use=check('I checked the intended purpose, privacy notice and legal basis.')
     box.append(field('Evidence URL',evidence),field('Basis',basis),rec[1],use[1],guard('Record verification',b=>{
       if(dirty||!rec[0].checked||!use[0].checked||!basis.value){toast('Save changes and complete the independent checks.');return}
       change({...a,op:'verify',evidence:evidence.value,basis:basis.value,recipient_checked:true,purpose_checked:true},'Evidence recorded.',b)
     }))
    }else if(!r.reason)box.append(guard('Create draft for approval',b=>{
     if(dirty)return toast('Save this revision first.')
     change({...a,op:'prepare'},'Draft prepared for separate approval.',b)
    }))
   }
  }
  box.append(small('Saved revision '+r.revision+' · Mailbox '+(r.verification||'unchecked')+' · Basis '+(r.basis||'unassessed')),btn('Open company',()=>{if(leave())openFirm(r.firm)}))
  return box
 }
 function show(){
  view.replaceChildren()
  const top=panel(),tags=row();tags.append(pill(data.held?'Outreach held':'Director approval'),pill(data.total+' linked drafts'),pill(data.decisions+' recipient decisions'))
  top.append(tags,el('h2','','Email review'),small('Sam can approve manual sending or automatic delivery. After 72 hours, a pre-approved follow-up can go out on a UK working day. Otherwise, review the follow-up or choose a screened call. Allow three working days after a follow-up. Replies, bookings and objections must stop the sequence.'))
  if(data.held)top.append(small('Saving a revision keeps it outside the sending queue. No release, approval or scheduling is available.'))
  view.append(top)
  if(data.tasks.length){view.append(el('h3','','Messages needing attention'));for(const t of data.tasks)view.append(taskCard(t))}
  const tools=row(),search=textInput('search',term),mode=choice([['all','All drafts'],['decide','Recipient decisions'],['Direct','Direct'],['Office','Office only'],['mine','My firms']])
  search.placeholder='Company or recipient';mode.value=filter;tools.append(field('Find a draft',search),field('Show',mode));view.append(tools)
  const grid=el('div','grid'),list=stack(),details=stack();grid.append(list,details);view.append(grid)
  const draw=()=>{
   list.replaceChildren();details.replaceChildren()
   const rows=data.rows.filter(r=>(filter==='all'||filter==='mine'&&r.owner===me||filter==='decide'&&r.decide||r.route===filter)&&[r.name,r.recipient,r.alternative].join(' ').toLowerCase().includes(term.trim().toLowerCase()))
   if(!rows.length){list.append(el('p','empty','No drafts match this view.'));return}
   const selected=rows.find(x=>x.id===active)||rows[0];active=selected.id
   list.append(small(rows.length+' matching drafts'))
   const scroll=stack();scroll.style.maxHeight='min(52vh,640px)';scroll.style.overflowY='auto';list.append(scroll)
   for(const r of rows){
    const b=btn(r.name+' · '+r.owner+' · '+(r.decide?'Choose recipient':r.route),()=>{
      if(r.id===active||!leave())return
      dirty=false;active=r.id;const old=scroll.scrollTop;draw();list.lastElementChild.scrollTop=old;details.focus({preventScroll:true});if(window.innerWidth<780)details.scrollIntoView({block:'start'})
    },r.id===active?'primary':'')
    b.style.textAlign='left';b.style.whiteSpace='normal';b.setAttribute('aria-pressed',String(r.id===active));scroll.append(b)
   }
   details.tabIndex=-1;details.append(editor(selected))
  }
  search.oninput=()=>{if(!leave()){search.value=term;return}dirty=false;term=search.value;draw()}
  mode.onchange=()=>{if(!leave()){mode.value=filter;return}dirty=false;filter=mode.value;draw()};draw()
 }
 async function refresh(){
  try{data=await api({op:'list'});if(alive())show()}catch(e){if(alive())view.replaceChildren(el('p','warn',e.message||'Review unavailable'),btn('Try again',refresh))}
 }
 await refresh()
}
