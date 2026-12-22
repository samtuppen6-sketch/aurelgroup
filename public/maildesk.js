// The server determines the mailbox, eligible contacts, approval and sending limits.
export function maildesk({db,esc,notify}){
 const root=()=>document.getElementById('maildesk-root');
 const today=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
 const stamp=t=>t&&Number.isFinite(Date.parse(t))?today.format(new Date(t)):'';
 const link=s=>{try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password?u:null}catch{return null}};
 const button=(op,label,id='',style='',disabled=false)=>`<button type="button" class="btn ${style}" data-md="${op}" data-mid="${esc(id)}"${disabled?' disabled':''}>${esc(label)}</button>`;
 const chip=(text,style='')=>`<span class="pill ${style}">${esc(text)}</span>`;
 const empty=(title,text)=>`<div class="empty"><strong>${esc(title)}</strong>${esc(text)}</div>`;
 const queue=m=>m.status==='approved'||m.status==='draft';
 const task=m=>['Call','Reply','Review follow-up','Check screening'].includes(m.task);
 const pageSize=12;
 let data=null,view='tasks',query='',group='',page=0,busy=false,dirty=false,version=0,controller=null;
 const hasChanges=()=>dirty;
 const abandon=()=>!dirty||window.confirm('Discard these unsaved changes?');
 const render=()=>'<div class="panel" role="status">Checking mailbox access…</div>';
 function clear(){
  ++version;controller?.abort();controller=null;data=null;view='tasks';query='';group='';page=0;busy=dirty=false;
 }
 function automation(b){
  const a=b.automation;
  if(a?.configured!==true)return '<p class="md-issue">Automatic delivery settings unavailable. Refresh to check.</p>';
  const held=data.enabled!==true||a.held!==false;
  const reason=a.blocked||(!b.confirmed?'Sign in to Sales Pro first.':!b.connected?'Connect Gmail to use this mailbox.':Number(b.used)>=Number(b.limit)?'Daily limit reached.':'');
  const state=held?'On hold':reason?'Blocked':'Active';
  const count=(n,label)=>(Number.isSafeInteger(n)&&n>=0?n:'—')+' '+label+(n===1?'':'s');
  const tz=a.timezone==='Europe/London'?'London time':a.timezone;
  const windowLabel=a.window&&tz?esc(a.window)+' '+esc(tz):'Window unavailable';
  return `<section aria-label="${esc(b.owner)} automatic delivery">
   <div class="md-line"><strong>Automatic delivery</strong>${chip(state,held||reason?'warn':'good')}</div>
   <div class="hint">${windowLabel} · UK working days</div>
   ${reason?`<div class="md-issue">${esc(reason)}</div>`:''}
   <div class="md-line">${chip(count(a.review,'draft')+' to approve')}${chip(count(a.pending,'first email')+' pending')}${chip(count(a.followups,'follow-up')+' pending')}</div>
   <div class="hint">${a.last_check&&stamp(a.last_check)?'Last automation check · '+esc(stamp(a.last_check)):'No automation check yet'}</div>
  </section>`;
 }
 function card(b){
  const mine=b.owner===data.operator, used=Number(b.used)||0, cap=Number(b.limit)||15;
  return `<article class="panel">
   <div class="panel-top"><h3>${esc(b.owner)}</h3>${chip(b.confirmed?'Login confirmed':'First sign-in needed',b.confirmed?'good':'warn')}</div>
   <div class="md-address">${esc(b.email)}</div>
   <div class="md-line"><span>${chip(b.connected?'Gmail connected':'Gmail pending',b.connected?'good':'warn')}</span>
   <span class="hint">${used} of ${cap} messages today</span></div>
   <progress value="${used}" max="${cap}" aria-label="${esc(b.owner)}’s daily allowance"></progress>
   <div class="hint">${b.checked_at?'Last check · '+esc(stamp(b.checked_at)):'No mailbox check yet'}</div>
   ${b.issue?`<p class="md-issue">${esc(b.issue)}</p>`:''}
   ${automation(b)}
   ${mine?`<div class="actions">${button('connect',b.connected?'Reconnect Google':'Connect Google','',b.connected?'':'primary',!b.confirmed)}${button('sync','Sync replies','','',!b.connected)}</div>
   <div class="hint">Only connect your own Aurel account. Google access lets Sales Pro check replies and send approved messages.</div>`:
   `<p class="hint">${esc(b.owner)} ${!b.confirmed?'needs to sign in to Sales Pro.':!b.connected?'needs to connect Gmail from this page.':'manages this connection.'}</p>`}
  </article>`;
 }
 const contacts=()=>data.candidates.filter(c=>data.admin||c.owner===data.operator&&!c.reason);
 const signature=owner=>'How we use business contact details and your rights\nhttps://aurelgroup.ai/legal/privacy\n\n'+(owner==='Sam'?'Sam Tuppen':'Neil Scanlan')+'\nAurel Group\nIf you would prefer no further emails, please reply and let me know.';
 const footer=owner=>'<div class="md-foot"><small>Added automatically</small>\n'+esc(signature(owner))+'</div>';
 const drafts='<button type="button" class="btn" data-nav="drafts">Open email review</button>';
 function overview(){
  const n=data.messages.filter(task).length, q=data.messages.filter(queue).length;
  const items=[['tasks','To-do',n],['contacts','Contacts',contacts().length],['review','Drafts & approval',q],['history','Activity',data.messages.length-q]];
  return `<div class="page-intro"><div><div class="overline">Trade outreach · London time</div>
   <h2>Mailboxes & follow-ups</h2><p>Follow-ups count towards each mailbox’s daily limit.</p></div>
   ${button('refresh','Refresh')}</div>
   <div class="callout ${data.enabled===true?'':'warning'}">${data.enabled===true?'<strong>Sending enabled.</strong> Sam must approve each message or sequence. Automatic delivery requires its own approval.':'<strong>Sending paused.</strong> Connecting Gmail and reviewing drafts will not release emails. Calls stay subject to their own hold and screening checks.'}</div>
   ${data.admin&&data.mailboxes.some(b=>b.issue?.includes('OAuth client'))?`<details class="panel"><summary>Google connection setup</summary><p>Use the Aurel web application in Google Cloud. Enable Gmail API and register the exact callback below. Set the OAuth client ID and secret in the Sales Pro project's Edge Function secrets, then connect each mailbox from its own login.</p><p><code>https://kfgjlupwiirmaoatgeid.supabase.co/functions/v1/aurel-trade-mail/callback</code></p><p>Use <code>AUREL_GMAIL_CLIENT_ID</code> and <code>AUREL_GMAIL_CLIENT_SECRET</code>. Keep the values in the server console.</p></details>`:''}
   <details><summary>How automatic delivery works</summary>
    <p>Each mailbox can send one approved message per 10-minute cycle during its working hours. First emails and separately approved follow-ups must go out within 24 hours of approval.</p>
    <p>If Sam approves both emails, the follow-up is due after 72 hours, moved to a working day. It expires 24 hours after the due time. Both emails count towards the daily limit. Replies, bookings, objections or changed evidence stop the sequence. Check other conversations and the calendar. Pause the sequence in Draft review if anything changes.</p>
   </details>
   <div class="actions">${drafts}</div>
   <div class="md-boxes">${data.mailboxes.map(card).join('')}</div>
   <div class="panel"><div class="md-tabs">${items.map(([k,t,v])=>`<button type="button" data-md="tab" data-mid="${k}" aria-pressed="${view===k}">${t} <span>${v}</span></button>`).join('')}</div>
   <div id="md-browser"></div></div>`;
 }
 function browse(){
  const el=root()?.querySelector('#md-browser');if(!el||!data)return;
  const types={tasks:[['Reply','Replies'],['Review follow-up','Follow-up reviews'],['Check screening','Screening checks'],['Call','Calls']],contacts:[['ready','Verified'],['check','Needs checks']],review:[['draft','Drafts'],['approved','Approved']],history:[['sent','Sent'],['replied','Replied'],['opted out','Opted out'],['bounced','Bounced'],['uncertain','Uncertain'],['sending','Sending']]};
  const tip={tasks:'Review replies first. Check automatic follow-ups in Email review. For manual sequences, choose a follow-up draft or a screened call.',contacts:'A company must pass the email checks before its assigned caller can draft a message.',review:'Check the recipient, evidence and wording in Email review. Only Sam can approve. The assigned owner sends manual emails.',history:'Review sent messages, replies and delivery issues here. Check Gmail before taking action on an uncertain send.'};
  el.innerHTML=`<p class="hint">${tip[view]}</p><div class="section-tools"><input class="search" type="search" id="md-search" aria-label="Search records" placeholder="Find a firm, email or caller" value="${esc(query)}">
   <select class="search" id="md-filter" aria-label="Filter by status"><option value="">All statuses</option>${types[view].map(([v,label])=>`<option value="${v}" ${v===group?'selected':''}>${label}</option>`).join('')}</select></div>
   <div id="md-results"></div>`;
  results();
 }
 function candidate(c){
  const url=data.admin&&link(c.evidence),canDraft=data.enabled===true&&c.owner===data.operator&&!c.reason&&!c.linked;
  return `<li><div class="md-line"><div><strong>${esc(c.name)}</strong> · ${esc(c.owner)}<div class="hint">${esc(c.email)} ${url?` · <a target="_blank" rel="noopener noreferrer" href="${esc(url.href)}">Source ↗</a>`:''}</div></div>
  <div class="actions">${chip(c.reason?'Needs checks':'Verified',c.reason?'warn':'good')}
  ${c.linked?drafts:c.reason==='Review required'&&data.admin&&data.enabled===true?button('check','Review checks',c.id):''}${canDraft?button('compose','Prepare draft',c.id,'primary'):''}</div></div>
  ${c.reason?`<div class="md-issue">${esc(c.reason)}</div>`:''}</li>`;
 }
 function message(m){
  const mine=data.operator===m.owner,box=data.mailboxes.find(b=>b.owner===m.owner);
  const ready=m.automatic!==true&&data.enabled===true&&mine&&box?.connected===true&&box.confirmed===true&&Number(box.used)<Number(box.limit);
  const dates=[m.sent_at?'Sent '+stamp(m.sent_at):'',m.reply_at?'Reply '+stamp(m.reply_at):m.due_at&&m.status==='sent'?'Follow-up '+stamp(m.due_at):''].filter(Boolean);
  const caution=['uncertain','opted out','bounced'].includes(m.status);
  return `<li><div class="md-line"><div><strong>${esc(m.name)}</strong> · ${esc(m.owner)}<div class="hint">${esc(m.email)}</div></div>
   <div class="actions">${chip(m.status,caution?'bad':m.status==='approved'?'good':'')}${task(m)?chip(m.task==='Call'?'Call due':m.task==='Reply'?'Review reply':m.task,'blue'):''}</div></div>
   ${dates.length?`<div class="hint">${esc(dates.join(' · '))}</div>`:''}
   ${m.automatic===true?`<div class="md-line">${chip('Automatic sequence','blue')}${task(m)&&view==='tasks'&&!['Call','Reply'].includes(m.task)?'':drafts}</div>`:''}
   ${m.auto_note?`<p class="hint">${esc(m.auto_note)}</p>`:''}
   ${m.issue?`<p class="md-issue">${esc(m.issue)}</p>`:''}
   ${m.snippet?`<blockquote>${esc(m.snippet)}</blockquote>`:''}
   ${m.task==='Call'?`<p class="hint">Phone status · ${esc(m.gate||'Check screening')}</p>`:''}
   <details${queue(m)?' open':''}><summary>${esc(m.subject||'Original email')}</summary><div class="md-text">${esc(m.body)}</div>${footer(m.owner)}</details>
   <div class="actions">${task(m)&&view==='tasks'?`${m.firm?`<button type="button" class="btn" data-open-call="${esc(m.firm)}">Open call record</button>`:''}${['Call','Reply'].includes(m.task)?button('done','Mark reviewed',m.id):drafts}`:''}
   ${data.admin&&m.status==='draft'?drafts:''}
   ${mine&&m.automatic!==true&&m.status==='approved'?button('send','Send now',m.id,'primary',!ready):''}
   ${queue(m)&&(mine||data.admin)?button('discard','Discard',m.id,'danger'):''}</div>
   ${m.status==='draft'&&m.automatic!==true&&!data.admin?'<div class="hint">Awaiting director approval.</div>':''}
   ${mine&&m.automatic!==true&&m.status==='approved'&&!ready?`<div class="hint">${!data.enabled?'Sending is paused.':!box?.connected?'Connect Gmail first.':'Check your mailbox status and daily limit.'}</div>`:''}</li>`;
 }
 function results(){
  const el=root()?.querySelector('#md-results');if(!el||!data)return;
  const rows=view==='contacts'?contacts():data.messages.filter(m=>view==='tasks'?task(m):view==='review'?queue(m):!queue(m));
  const search=query.toLocaleLowerCase('en-GB').trim();
  const filtered=rows.filter(r=>(!group||group===(view==='contacts'?(r.reason?'check':'ready'):view==='tasks'?r.task:r.status))&&[r.name,r.email,r.owner,r.subject].join(' ').toLocaleLowerCase('en-GB').includes(search));
  const count=filtered.length;page=Math.max(0,Math.min(page,Math.ceil(count/pageSize)-1));
  const first=page*pageSize,last=Math.min(count,first+pageSize);
  const blanks={tasks:['No open follow-ups','Replies, follow-up decisions and screened call reminders will appear here.'],contacts:['No candidates yet','Contacts will appear here when they enter the post-pilot pool.'],review:['No drafts waiting','Saved drafts will appear here for review.'],history:['No activity yet','Delivery updates and replies will appear here.']};
  el.innerHTML=count?`<ul class="mini-list">${filtered.slice(first,last).map(view==='contacts'?candidate:message).join('')}</ul>
   ${count>pageSize?`<div class="md-line"><span class="hint">${first+1}–${last} of ${count}</span><div class="actions">${button('prev','Previous','','',page===0)}${button('next','Next','','',last===count)}</div></div>`:''}`:
   search||group?empty('No matches','Try another search or change the filter.'):empty(...blanks[view]);
 }
 function editor(mode,c){
  const el=root()?.querySelector('#md-browser');if(!el)return;
  const verify=mode==='check';
  if(!data.enabled||c.linked)return;
  if(verify?(!data.admin||c.reason!=='Review required'):c.owner!==data.operator||c.reason)return;
  const src=verify&&link(c.evidence);
  el.innerHTML=`<form data-md-form="${mode}" data-mid="${esc(c.id)}" autocomplete="off">
  <h3>${verify?'Verify this address':'Prepare a draft'}</h3><p><strong>${esc(c.name)}</strong> · ${esc(c.email)}</p>
  <p class="hint">Assigned to ${esc(c.owner)}${src?` · <a href="${esc(src.href)}" target="_blank" rel="noopener noreferrer">Check published source ↗</a>`:''}</p>
  ${verify?`
   <label class="field">Basis for this email<select required name="basis"><option value="">Choose a basis</option><option value="legitimate_interest">Corporate B2B · legitimate interests assessed</option><option value="consent">Consent already documented</option></select></label>
   <label class="field">Evidence link<input type="url" name="evidence" minlength="8" maxlength="600" placeholder="https://" required value="${esc(src?src.href:'')}"></label>
   <label class="md-confirm"><input required name="recipient_checked" type="checkbox">I independently confirmed current ownership and deliverability of the selected address.</label>
   <label class="md-confirm"><input required name="purpose_checked" type="checkbox">I checked the intended use, privacy information and timing.</label>
   <label class="md-confirm"><input required name="confirmed" type="checkbox">I checked the address against its source, verified the corporate subscriber and assessment or documented consent, and checked for objections and opt-outs.</label>`:`
   <label class="field">Subject<input required name="subject" minlength="3" maxlength="150"></label>
   <label class="field">Message<textarea required rows="7" name="body" minlength="30" maxlength="3800" placeholder="Mention a verified detail about the company, ask one relevant question and leave space for the automatic sign-off."></textarea></label>
   ${footer(c.owner)}`}
   <div class="actions"><button class="btn primary" type="submit">${verify?'Save verification':'Save for approval'}</button>${button('cancel','Cancel')}</div></form>`;
  el.querySelector('select,input')?.focus();
 }
 async function rpc(arg){
  const {data:value,error}=await db.rpc('aurel_trade_work',{action_name:'mail',arg});
  if(error||value?.error)throw Error(error?.code==='P0001'?error.message:value?.error||'Could not complete the mailbox request. Refresh and check access.');
  return value;
 }
 async function edge(op,id){
  const {data:value,error}=await db.functions.invoke('aurel-trade-mail',{body:op==='send'?{op,id}:{op}});
  if(error||value?.error||!(op==='connect'?value?.url:value?.ok===true)){
   let msg=value?.error;
   if(!msg&&error?.context?.json)try{msg=(await error.context.json())?.error}catch{}
   throw Error(msg||(op==='send'?'Delivery is unconfirmed. Check Gmail and refresh before retrying.':'Check the mailbox connection and try again.'));
  }
  return value;
 }
 function live(v){return v===version&&root()}
 async function status(v){
  try{
   const result=await rpc({op:'status'});
   if(!live(v))return;
   if(!result?.operator||!['mailboxes','candidates','messages'].every(k=>Array.isArray(result[k])))throw Error('Mailbox status is incomplete. Try refreshing.');
   data=result;root().innerHTML=overview();browse();
  }catch(err){
   if(!live(v))return;
   data=null;root().innerHTML=`<section class="panel"><p role="alert">${esc(err.message)}</p>${button('refresh','Retry')}</section>`;
  }
 }
 async function run(fn){
  const v=version,el=root();if(!el||busy)return;
  busy=true;el.inert=true;el.setAttribute('aria-busy','true');
  try{await fn(v)}catch(err){if(live(v))notify(err.message||'Could not complete the request.',true)}
  finally{if(live(v)){busy=false;el.inert=false;el.removeAttribute('aria-busy')}}
 }
 function select(next){
  view=next;page=0;query='';group='';dirty=false;
 }
 async function submit(e){
  e.preventDefault();const form=e.target;
  if(!data||!form.matches('[data-md-form]')||busy||!form.reportValidity())return;
  const id=form.dataset.mid,c=contacts().find(r=>r.id===id);if(!c)return;
  const fields=new FormData(form),get=key=>String(fields.get(key)||'').trim();
  const verify=form.dataset.mdForm==='check';
  if(verify){
   if(!data.enabled||!data.admin||c.reason!=='Review required'||!fields.has('recipient_checked')||!fields.has('purpose_checked')||!fields.has('confirmed')||!get('basis'))return;
   if(!link(get('evidence'))||get('evidence').length>600)return notify('Supply a valid HTTPS evidence link without embedded credentials.',true);
  }else{
   if(c.owner!==data.operator||c.reason)return;
   if(get('subject').length<3||get('subject').length>150||get('body').length<30||get('body').length>3800)return notify('Use 3–150 characters in the subject and 30–3,800 in the message.',true);
  }
  const arg=verify?{op:'verify',id,basis:get('basis'),evidence:get('evidence'),confirmed:true,recipient_checked:true,purpose_checked:true}:{op:'draft',id,subject:get('subject'),body:get('body')};
  await run(async v=>{
   await rpc(arg);if(!live(v))return;
   dirty=false;if(!verify)select('review');
   notify(verify?'Verification saved.':'Draft saved for approval.');
   await status(v);
  });
 }
 async function click(e){
  const btn=e.target.closest('[data-md]');if(!btn||btn.disabled||busy)return;
  const op=btn.dataset.md,id=btn.dataset.mid;
  if(op==='tab'&&data){if(!abandon())return;select(id);root().innerHTML=overview();browse();return}
  if(op==='cancel'){if(!abandon())return;dirty=false;browse();return}
  if(op==='prev'||op==='next'){page+=op==='next'?1:-1;results();root()?.querySelector('#md-browser')?.scrollIntoView({block:'start'});return}
  if(op==='check'||op==='compose'){const c=contacts().find(r=>r.id===id);if(c)editor(op,c);return}
  if(!abandon())return;
  await run(async v=>{
   if(op==='refresh'){dirty=false;await status(v);return}
   const box=data.mailboxes.find(b=>b.owner===data.operator);
   if(op==='connect'){
    if(!box?.confirmed)return;
    const result=await edge('connect'),url=link(result.url);if(!live(v))return;
    if(!url||url.origin!=='https://accounts.google.com')throw Error('The Google sign-in link is invalid.');
    dirty=false;window.location.assign(url.href);return;
   }
   if(op==='sync'){
    if(!box?.connected)return;
    await edge('sync');if(!live(v))return;notify('Mailbox checked.');dirty=false;await status(v);return;
   }
   const m=data.messages.find(r=>r.id===id);if(!m)return;
   const mine=data.operator===m.owner;
   if(!data.admin&&!mine)return;
   const prompts={
    done:['Reply','Call'].includes(m.task)&&`Mark this ${m.task.toLowerCase()} task for ${m.name} as reviewed? This closes the reminder only.`,
    discard:queue(m)&&`Discard the unsent draft to ${m.email}?`,
    send:mine&&m.automatic!==true&&m.status==='approved'&&data.enabled===true&&box?.confirmed&&box.connected&&Number(box.used)<Number(box.limit)&&`Send this approved message now?\n\nFrom ${box.email}\nTo ${m.email}\n\n${m.subject}\n\n${m.body}\n\n${signature(m.owner)}\n\nCheck the inbox and calendar again before confirming.`
   };
   if(!Object.hasOwn(prompts,op)||!prompts[op]||!window.confirm(prompts[op]))return;
   if(op==='send'){
    try{await edge(op,id)}catch(err){if(live(v))await status(v);throw err}
   }else await rpc({op,id});
   if(!live(v))return;
   notify(({send:'Message sent.',discard:'Draft discarded.',done:'Reminder closed.'})[op]);
   await status(v);
  });
 }
 async function start(){
  clear();const el=root();if(!el)return;
  controller=new AbortController();const opts={signal:controller.signal};
  el.addEventListener('click',click,opts);el.addEventListener('submit',submit,opts);
  el.addEventListener('input',e=>{
   if(e.target.id==='md-search'){query=e.target.value;page=0;results()}
   else if(e.target.closest('[data-md-form]'))dirty=true;
  },opts);
  el.addEventListener('change',e=>{if(e.target.id==='md-filter'){group=e.target.value;page=0;results()}},opts);
  window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}},opts);
  await run(status);
 }
 return {render,start,clear,hasChanges};
}

