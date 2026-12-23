// Private decision records only. Identity and permissions are checked again by the RPC.
import {voice} from './voice.js?v=con1';
import {trial} from './trial.js?v=jan1';

const labels={summary:'Summary',findings:'Evidence',questions:'Questions',solutions:'Possible improvements',price:'Internal fee guide',nextSteps:'Next actions',followup:'Held follow-up'};
const groups={A:'Direct route and signed evidence',B:'Other routes and signed evidence',C:'Other prepared brief',D:'Both routes outside the prepared briefs',E:'Phone route only at baseline',Other:'Additional supplier and employer evidence'};
const choices={decide:['Reviewed','Recheck'],case:['Reviewed','Recheck','Park','Partner ready'],fact:['Accepted','Rejected'],note_review:['Approved','Discarded']};
export function januaryReview({root,db,esc,notify,safeUrl}){
 const life=new AbortController();
 const live=()=>!life.signal.aborted&&root.isConnected;
 let data, tab='Departments', selected='', cohort='', child, pending=false, edited=false, forms=[];
 const dirty=()=>!!(edited||pending||child?.dirty());
 const reset=()=>{child?.stop();child=null;forms=[];edited=false};
 function stop(){life.abort();reset();root.replaceChildren();data=null}
 const leave=()=>!pending&&(!dirty()||window.confirm('Discard unsaved review edits, local audio and text?'));
 const admin=()=>data.operator==='Sam';
 const get=s=>root.querySelector(s);
 const notifyLive=(msg,bad=false)=>{if(live())notify(msg,bad)};
 const link=(s,url)=>{
   const href=safeUrl(url);
   return href&&href!=='#'?'<a href="'+esc(href)+'" target="_blank" rel="noreferrer noopener">'+esc(s)+' ↗</a>':'';
 };
 const help=t=>'<p class="muted">'+esc(t)+'</p>';
 const time=t=>t?new Date(t).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Europe/London'})+' UK':'Unknown';
 const stamp=t=>t?new Date(t).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'Europe/London'}):'Unknown';
 async function request(arg){
   if(!live())throw Error();
   const {data:value,error}=await db.rpc('aurel_january_review',{arg});
   if(!live()||error||!value)throw Error();
   return value;
 }
 async function refresh(){
   reset();pending=true;
   root.innerHTML='<p role="status">Checking access and loading current records…</p>';
   try{
     data=await request({cmd:'board'});
     if(!['Sam','Neil'].includes(data.operator)||!['actions','cases','facts','notes'].every(k=>Array.isArray(data[k])))throw Error();
     if(tab==='Comparison'&&!admin())tab='Departments';
     if(selected&&!data.cases.some(c=>c.firm===selected)){selected='';tab='Firms'}
     render();
   }catch{
     if(live()){
       data=null;
       root.innerHTML='<section class="panel stack"><h2>January review unavailable</h2><p>Check your access and reload before continuing. No sample records are shown.</p><div><button data-reload>Try again</button></div></section>';
     }
   }finally{pending=false}
 }
 const decision=(arg,title,options=choices[arg.cmd],more='')=>{
   const index=forms.push(arg)-1;
   return `<details><summary>${esc(title)}</summary><form data-review-index="${index}" class="stack jan-review">
     <label>Decision<select name="decision" required><option value="">Select a decision</option>${options.map(s=>'<option>'+s+'</option>').join('')}</select></label>
     <label>Reason or supporting evidence<textarea name="why" minlength="10" maxlength="500" required placeholder="Explain the check and any remaining uncertainty. Omit personal details."></textarea></label>
     ${arg.cmd==='case'?`<div class="grid"><label>Review minutes<input name="minutes" min="1" max="1440" step="1" type="number"></label><label>Direct cost (£)<input name="cost_gbp" min="0" max="100000" step="0.01" type="number"></label></div>${help('Leave unknown amounts blank. Record zero cost only if confirmed.')}`:''}
     ${more}<div><button class="primary" type="submit">Save internal decision</button></div>
   </form></details>`;
 };
 function departments(){
   const w=data.weekly;
   return `<section class="panel stack"><h2>Department checks</h2><p>Each rule prepares a measure for a named partner. Review the evidence before recording a decision. A joint check can be reviewed by either partner.</p>
     ${w?'<article class="jan-dept"><div class="eyebrow">Last seven days · your accessible firms</div><h3>'+esc(w.new)+' newly ready for partner review</h3>'+help(w.reviews+' company decisions · '+w.accepted+' accepted facts · '+(w.unknown||!w.reviews?'Total effort and cost unknown':w.minutes+' minutes of review · £'+Number(w.direct).toFixed(2)+' direct spend excluding labour'))+help('A first partner review is counted once per company. Screening, permission and spending authority are separate checks.')+'</article>':''}
     <div class="grid">${data.actions.map(a=>`<article class="stack jan-dept">
       <div><div class="eyebrow">${esc(a.lead)} · Due ${esc(stamp(a.due))}</div><h3>${esc(a.department)}</h3></div>
       <p>${esc(a.objective)}</p><div class="ops-capacity"><strong>${esc(a.value??'—')}</strong><p>${esc(a.metric)}</p></div>
       ${help(a.detail)}${help('Metric refreshed '+time(a.observed))}<div class="pill">${esc(a.decision||'Awaiting review')}</div>
       ${String(a.lead).split(/\s*\+\s*/).includes(data.operator)?decision({cmd:'decide',task:a.task,revision:a.revision},'Review check'):''}
     </article>`).join('')}</div>${!data.actions.length?help('No departmental checks available.'):''}</section>`;
 }
 function firms(){
   const list=data.cases.filter(c=>!cohort||c.cohort===cohort);
   const current=list.find(c=>c.firm===selected);
   return `<section class="panel stack"><h2>Research groups</h2>
     <p>A–E cover the original 224 firms. Other shows additional supplier and employer evidence outside that group. Counts reflect your current access. Check dates and conflicting registrations again. A director listing alone cannot establish spending authority.</p>
     <div class="grid"><label>Group<select data-group>
       <option value="">All firms (${data.cases.length})</option>${Object.entries(groups).map(([letter,label])=>`<option value="${letter}" ${letter===cohort?'selected':''}>${letter} · ${label} (${data.cases.filter(c=>c.cohort===letter).length})</option>`).join('')}
     </select></label>
     <label>Company<select data-firm><option value="">Choose a company</option>${list.map(c=>`<option value="${esc(c.firm)}" ${c===current?'selected':''}>${esc([c.name,c.reg,c.review||'Pending'].join(' · '))}</option>`).join('')}</select></label></div>
     ${current?firmDetail(current):help(list.length?'Select a company to see its sources and review notes.':'No firms visible in this group.')}</section>`;
 }
 function factForm(f){
   const date=new Date().toISOString().slice(0,10);
   const cutoff=new Date(Date.now()-30*86400000).toISOString().slice(0,10);
   const source=safeUrl(f.source);
   const eligible=source&&source!=='#'&&f.published&&f.published<=date&&f.review_after>=date&&(f.kind!=='Employer to check'||f.published>=cutoff);
   const blocked=eligible?'':help('Missing or stale source dates, invalid links and employer notices older than 30 days require a fresh check. Leave this pending or reject with a reason.');
   const canRecheck=source&&source!=='#'&&(!f.published||f.published<=date)&&(f.kind!=='Employer to check'||f.published>=cutoff);
   const extra=canRecheck?`${f.published?'':'<label>Date on original publication<input type="date" name="published" min="1990-01-01" max="'+date+'"></label>'}
      <label class="jan-tick"><input type="checkbox" name="rechecked"> I rechecked the entity, source date and status, including the employer and expiry for vacancies. Supplier and buyer are separate.</label>`:'';
   return (canRecheck&&!eligible?help('Use the original dated source to refresh this evidence. Leave unresolved items pending.'):blocked)+decision({cmd:'fact',id:f.id},'Review evidence',canRecheck?choices.fact:['Rejected'],extra);
 }
 function firmDetail(c){
   const extra=c.cohort==='Other'||c.revision==null;
   const v=c.validation||{}, facts=data.facts.filter(f=>f.firm===c.firm), notes=data.notes.filter(n=>n.firm===c.firm);
   const checks=`<p>For partner review, describe the supported role and what remains unknown in at least 30 characters. No release is implied.</p>
     <label>Source for the responsible role<input name="role_url" type="url" maxlength="1000" placeholder="https://"></label>
     <label class="jan-tick"><input type="checkbox" name="confirmed"> I checked the identity, one current business reason, role, published company route and restrictions.</label>
     ${v.trading_name&&!c.alias?'<label class="jan-tick"><input type="checkbox" name="accept_alias"> I checked the trading name '+esc(v.trading_name)+' against this entity. Use it for employer matching only.</label>':''}`;
   return `<div class="ops-item"><div><h2>${esc(c.name)}</h2>${help([c.reg,c.cohort,c.owner||'Unassigned',c.gate].join(' · '))}</div>${extra?'<span class="pill">Evidence only</span>':`<div class="row"><button type="button" data-conversation>Review a conversation</button><button type="button" data-talk-firm="${esc(c.firm)}">Open history &amp; drafts</button></div>`}</div>
     ${extra?help('Outside A–E. Check the employer or supplier identity, publication and date before accepting a fact.'):`<div class="ops-capacity"><h3>${esc(v.role||'Role to establish')}</h3><p>${esc(v.finding||'No reviewed finding yet.')}</p><p>${esc(v.next_step)}</p>
       ${help([c.registry_state||'Register unchecked',String(c.director_count??'Unknown')+' directors'].join(' · '))}
       ${help([c.route||'Check route',...(c.signals||[]).map(x=>x.replaceAll('_',' ')),c.commercial_date?'Event '+stamp(c.commercial_date):'',c.registry_checked?'Register checked '+stamp(c.registry_checked):''].filter(Boolean).join(' · '))}
       ${v.trading_name?'<p>'+esc(c.alias?'Reviewed trading name · ':'Proposed trading name · ')+esc(v.trading_name)+' '+link('Check name',v.trading_source)+'</p>':''}
       ${c.review?help(c.review+' · Next review '+stamp(c.due)+' · '+(c.reason||'')):''}
       <div class="row">${link('Register','https://find-and-update.company-information.service.gov.uk/company/'+encodeURIComponent(c.reg)+'/officers')}${link('Source',v.source)}${link('Support',v.support)}</div>
     </div>
     ${decision({cmd:'case',firm:c.firm,revision:c.revision},'Review company · '+(c.review||'Pending'),choices.case,checks)}`}
     <h3>Commercial evidence (${facts.length})</h3>${facts.map(f=>`<article class="jan-review stack">
       <div><strong>${esc(f.kind)} · ${esc(f.status)}</strong>${help('Published '+stamp(f.published)+' · Check again '+stamp(f.review_after))}</div>
       <p>${esc(f.proof)}</p>${help([f.check,f.end?'Listed end '+stamp(f.end):'',f.basis].filter(Boolean).join(' · '))}<div>${link('Check original publication',f.source)}</div>
       ${f.status==='Pending'?factForm(f):''}
     </article>`).join('')||help('No additional evidence recorded.')}
     ${extra?'':`<h3>Conversation notes (${notes.length})</h3>${notes.map(n=>`<article class="stack jan-review">
       <div><strong>${esc(n.method)} · ${esc(n.state)}</strong>${help('Recorded '+stamp(n.recorded)+' · Expires '+stamp(n.expires))}</div>
       ${n.state==='Discarded'?'':`<div class="stack jan-body">${Object.entries(labels).filter(([k])=>n.body?.[k]).map(([k,label])=>`<div><strong>${label}</strong><div class="ops-text">${esc(n.body[k])}</div></div>`).join('')}</div>`}
       ${n.state==='Draft'&&admin()?decision({cmd:'note_review',id:n.id,revision:n.revision},'Review note for internal use'):''}
     </article>`).join('')||help('There are no current notes for this company.')}`}`;
 }
 function render(){
   if(!live())return;
   reset();
   const tabs=['Departments','Firms',...(admin()?['Comparison']:[])];
   const stat=(value,label)=>'<div class="ops-stat"><strong>'+esc(value)+'</strong>'+esc(label)+'</div>';
   const current=data.cases.find(c=>c.firm===selected);
   root.innerHTML=`<div class="ops-banner"><div><div class="eyebrow">January 2027 · ${esc(data.operator)}</div>
     <h2>Readiness review</h2><p>Decisions here stay internal. They cannot clear a restriction, change ownership, authorise a call or send a message.</p></div></div>
     <div class="ops-stats">${stat(data.actions.filter(a=>a.decision!=='Reviewed').length,'Checks to review')}${stat(data.cases.length,'Firms in view')}${stat(data.facts.filter(f=>f.status==='Pending').length,'Pending facts')}${stat(data.notes.filter(n=>n.state==='Draft').length,'Draft notes')}</div>
     <div class="row ops-between"><div class="row jan-tabs">${tabs.map(t=>`<button data-jan="${t}" aria-pressed="${t===tab}">${t}</button>`).join('')}</div><button data-reload>${tab==='Conversation'?'Back to company':'Refresh'}</button></div>
     ${tab==='Departments'?departments():tab==='Firms'?firms():'<div data-child class="stack"></div>'}`;
   if(tab==='Comparison'&&admin())child=trial({root:get('[data-child]'),request,esc,safeUrl,notify:notifyLive});
   if(tab==='Conversation'&&current&&current.cohort!=='Other'&&current.revision!=null){
     const firm=current.firm;
     child=voice({root:get('[data-child]'),company:current.name,esc,notify:notifyLive,save:async({id,basis,method,body,permitted,reviewed,mode})=>{
       if(pending||!live()||permitted!==true||reviewed!==true||!['manual','audio'].includes(mode))return false;
       pending=true;
       try{return (await request({cmd:'note',firm,id,basis,method,body,permitted,reviewed,mode})).ok===true}
       finally{pending=false}
     }});
   }
 }
 const on=(event,fn)=>root.addEventListener(event,fn,{signal:life.signal});
 on('input',e=>{if(e.target.closest('form[data-review-index]'))edited=true});
 on('change',e=>{
   const el=e.target, group=el.matches('[data-group]');
   if(!group&&!el.matches('[data-firm]'))return;
   if(!leave()){el.value=group?cohort:selected;return}
   if(group){cohort=el.value;selected=''}else selected=el.value;
   render();
 });
 on('click',e=>{
   const btn=e.target.closest('[data-jan],[data-conversation],[data-reload]');
   if(!btn||!leave())return;
   if(btn.matches('[data-conversation]')){tab='Conversation';render();return}
   const reload=btn.matches('[data-reload]')||tab==='Conversation';
   tab=btn.dataset.jan||(tab==='Conversation'?'Firms':tab);
   if(reload)refresh();else render();
 });
 on('submit',async e=>{
   const form=e.target.closest('form[data-review-index]');
   if(!form)return;
   e.preventDefault();
   if(pending||!live())return;
   const row=forms[Number(form.dataset.reviewIndex)];
   if(!row)return;
   const fields=Object.fromEntries(new FormData(form));
   const why=fields.why.trim();
   if(!choices[row.cmd].includes(fields.decision)||why.length<10||why.length>500)return notifyLive('Choose a decision and give a reason of 10 to 500 characters.',true);
   const arg={...row,decision:fields.decision,why};
   if(row.cmd==='case'){
     if(fields.accept_alias)arg.accept_alias=true;
     if(fields.decision==='Partner ready'){
       if(!fields.confirmed||safeUrl(fields.role_url)==='#'||why.length<30)return notifyLive('Confirm the evidence and add an HTTPS role source and at least 30 characters of reasoning.',true);
       arg.confirmed=true;arg.role_url=fields.role_url;
     }
   }
   if(row.cmd==='fact'&&fields.decision==='Accepted'){
     const fact=data.facts.find(f=>f.id===row.id);
     if(!fields.rechecked||(!fact.published&&!fields.published))return notifyLive('Check the publication and confirm the evidence first.',true);
     arg.rechecked=true;if(fields.published)arg.published=fields.published;
   }
   if(row.cmd==='case')for(const key of ['minutes','cost_gbp'])arg[key]=fields[key]===''?null:Number(fields[key]);
   const others=[...root.querySelectorAll('form[data-review-index]')].some(f=>f!==form&&[...new FormData(f).values()].some(Boolean));
   if(!window.confirm('Save this internal decision?'+(others?' Other unsaved form edits will be discarded.':'')))return;
   pending=true;
   const button=form.querySelector('button');button.disabled=true;
   try{
     if((await request(arg)).ok!==true)throw Error();
     notifyLive('Internal decision recorded.');
     await refresh();
   }catch{
     notifyLive('Save unconfirmed. Refresh and check permissions and current evidence before retrying.',true);
   }finally{pending=false;button.disabled=false}
 });
 window.addEventListener('beforeunload',e=>{if(dirty()){e.preventDefault();e.returnValue=''}},{signal:life.signal});
 window.addEventListener('pagehide',stop,{signal:life.signal});
 refresh();
 return {dirty,stop};
}
