import {commercial} from './commercial.js?v=run1';
import {delivery} from './delivery.js?v=run1';
import {executive} from './executive.js?v=run1';
import {profile} from './profile.js?v=run1';
import {phonePlan} from './phone-plan.js?v=run1';
import {rehearsal} from './rehearsal.js?v=run1';
const toolsByView=new Map(Object.entries({commercial,delivery,executive,profile,phoneplan:phonePlan,practice:rehearsal}));
let workspaceTool;
import {januaryReview} from './january.js?v=prov1';
import {conversationDesk} from './conversations.js?v=run1';
import {workspace} from './operations.js?v=run1';
const opViews=['today','inbox','drafts','evidence','money','performance'];
const personalViews=['profile','delivery','phoneplan','practice','today','january','conversations','inbox','drafts','evidence','trades','kit','mailboxes'];
import {salesKit} from './sales-kit.js?v=20261221d';
import {conversion} from './conversion.js?v=20261221d';
import {maildesk} from './maildesk.js?v=seq1';
import {intelligence} from './intelligence.js?v=ops1';
import {tradeDesk} from './trade-desk.js?v=prov1';
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.112.3';

const config=window.AUREL_CONFIG||{};
const configured=/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(config.supabaseUrl||'') && !String(config.supabaseAnonKey||'').startsWith('YOUR_');
const db=configured?createClient(config.supabaseUrl,config.supabaseAnonKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}}):null;
const app=document.querySelector('#app');
const modal=document.querySelector('#modal');
const modalBody=document.querySelector('#modal-body');
const safeUrl=(s)=>{try{const u=new URL(String(s||''));return u.protocol==='https:'&&(!u.username&&!u.password)?u.href:'#'}catch{return '#'}};
const esc=(v)=>String(v??'').replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
const money=(v)=>new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP',maximumFractionDigits:0}).format(Number(v||0));
const date=(v)=>v?new Date(v).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}):'—';
const short=(v,n=70)=>String(v||'').length>n?String(v).slice(0,n)+'…':String(v||'');
const pill=(v)=>`<span class="pill ${['qualified','approved','sent','replied','engaged','contract_won','done'].includes(v)?'good':['failed','cancelled','lost','disqualified'].includes(v)?'bad':['discovered','draft','researching','open'].includes(v)?'warn':'blue'}">${esc((v||'—').replaceAll('_',' '))}</span>`;
const icon=(name)=>({executive:'◫',profile:'◎',commercial:'▧',delivery:'✓',phoneplan:'☎',conversations:'◍',performance:'▥',today:'◉',inbox:'↳',drafts:'▤',evidence:'◇',money:'£',kit:'◇',conversion:'▤',mailboxes:'✉',intelligence:'▥',trades:'◈',dashboard:'▦',companies:'▤',outreach:'✉',tasks:'☑',pipeline:'◫',calls:'◷',research:'⌕',settings:'⚙'}[name]||'▣');
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.querySelector('.sidebar.open'))document.querySelector('.ops-menu-close').click()});
const nav=[['today','Today'],['executive','Executive'],['january','January review'],['profile','Company profiles'],['conversations','Conversations'],['commercial','Proposals & billing'],['delivery','My delivery'],['phoneplan','Phone plan'],['inbox','Website enquiries'],['evidence','Tender evidence'],['drafts','Draft review'],['trades','Trade calls'],['mailboxes','Mailboxes & tasks'],['money','Finance'],['performance','Weekly review'],['conversion','Conversion'],['intelligence','Enrichment'],['kit','Sales playbook'],['dashboard','Other campaigns'],['companies','Prospect search'],['outreach','Original drafts'],['tasks','Tasks & replies'],['pipeline','Original opportunities'],['calls','Booked calls'],['research','Discovery'],['settings','Settings']];
const stages=['discovery','call_booked','audit_proposed','audit_won','auditing','pilot_proposed','pilot_running','contract_proposed','contract_won','lost'];
const T=['aurel_companies','aurel_contacts','aurel_research','aurel_outreach','aurel_inbound','aurel_tasks','aurel_opportunities','aurel_activities','aurel_discovery_runs','aurel_settings','aurel_members'];
let state={session:null,member:null,view:({'#executive':'executive','#commercial':'commercial','#delivery':'delivery','#profile':'profile','#phoneplan':'phoneplan','#practice':'practice','#january':'january','#conversations':'conversations','#performance':'performance','#today':'today','#trades':'trades','#money':'money','#drafts':'drafts','#inbox':'inbox','#evidence':'evidence','#enrichment':'intelligence','#playbook':'kit','#conversion':'conversion','#mailboxes':'mailboxes'})[location.hash]||'today',query:'',filter:'all',data:{},busy:false};
const rows=(table)=>state.data[table]||[];
const co=(id)=>rows('aurel_companies').find(x=>x.id===id)||{};
const contact=(id)=>rows('aurel_contacts').find(x=>x.id===id)||{};
const byCo=(table,id)=>rows(table).filter(x=>x.company_id===id);
const settings=(key)=>rows('aurel_settings').find(x=>x.key===key)?.value||{};
const isAdmin=()=>['admin','director'].includes(state.member?.role);
function notify(message,negative=false){const t=document.querySelector('#toast');t.className='toast';t.style.background=negative?'#8f4141':'#1d4357';t.textContent=message;clearTimeout(notify.timer);notify.timer=setTimeout(()=>{t.className='';t.textContent=''},5000)}
function open(title,body){document.querySelector('#modal-title').textContent=title;modalBody.innerHTML=body;modal.showModal();}
function close(){modal.close()}
const f=(label,name,type='text',value='',attrs='')=>`<label class="field">${label}<input name="${name}" type="${type}" value="${esc(value)}" ${attrs}></label>`;
const ta=(label,name,value='',attrs='')=>`<label class="field">${label}<textarea name="${name}" ${attrs}>${esc(value)}</textarea></label>`;
const sel=(label,name,options,current)=>`<label class="field">${label}<select name="${name}">${options.map(x=>`<option value="${esc(x)}" ${x===current?'selected':''}>${esc(x.replaceAll('_',' '))}</option>`).join('')}</select></label>`;
const formButtons=(label='Save')=>`<div class="modal-actions"><button type="button" class="btn" data-action="close">Cancel</button><button type="submit" class="btn primary">${esc(label)}</button></div>`;
const empty=(title,description)=>`<div class="empty"><strong>${esc(title)}</strong>${esc(description)}</div>`;
const table=(cols,items)=>`<div class="table-wrap"><table><thead><tr>${cols.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${items}</tbody></table></div>`;
const kit=salesKit({db,esc,money,notify,open,close,modalBody});
const report=conversion({db,esc,money,notify});
const mailroom=maildesk({db,esc,notify});
let kitId;
let january;
let conversations;
const ops=workspace({db,esc,notify,go});
function clearExtras(){workspaceTool?.stop();workspaceTool=null;january?.stop();january=null;conversations?.stop();conversations=null;ops.clear();kit.clear();report.clear();mailroom.clear();kitId=undefined;}
function allowLeave(){return !(workspaceTool?.dirty()||january?.dirty()||conversations?.dirty()||ops.dirty()||kit.hasChanges()||mailroom.hasChanges())||confirm('Leave this page and discard unsaved changes?')}
const intel=intelligence({db,esc,money,safeUrl});
const desk=tradeDesk({db,esc,safeUrl,money,date,notify,open,close,modalBody});
function shell(){return `<div class="shell"><aside class="sidebar" id="sidebar"><button type="button" class="ops-menu-close" data-action="menu" aria-label="Close navigation">×</button><div class="brand">AUREL<small>SALES PRO / INTELLIGENCE</small></div><nav class="nav" aria-label="Sales Pro">${nav.slice(0,18).filter(([id])=>state.member?.role!=='caller'||personalViews.includes(id)).map(([id,label])=>`<button data-nav="${id}" class="${state.view===id?'active':''}"><span style="font-size:19px;width:20px;text-align:center">${icon(id)}</span>${label}</button>`).join('')}${state.member?.role==='caller'?'':`<details class="past-campaigns" ${nav.slice(18).some(([id])=>id===state.view)?'open':''}><summary>Other tools</summary>${nav.slice(18).filter(([id])=>state.member?.role!=='caller'||personalViews.includes(id)).map(([id,label])=>`<button data-nav="${id}" class="${state.view===id?'active':''}"><span style="font-size:19px;width:20px;text-align:center">${icon(id)}</span>${label}</button>`).join('')}</details>`}</nav><div class="sidebar-foot"><strong>Aurel Group</strong>Commercial Growth Intelligence<br>Private · Outreach held</div></aside><main class="main"><header class="topbar"><div style="display:flex;gap:12px;align-items:center"><button class="btn mobile-menu" aria-label="Open navigation" data-action="menu">☰</button><div><div class="eyebrow">Business Development</div><h1>${esc(nav.find(x=>x[0]===state.view)?.[1]||(state.view==='practice'?'Practice deal':'Sales Pro'))}</h1></div></div><div class="top-actions"><span class="live-badge">● OUTREACH HELD</span><span class="avatar">${state.member?.role==='caller'?'NS':'ST'}</span><button type="button" data-action="logout" class="btn">Sign out</button></div></header><div class="content" id="content">${body()}</div></main></div>`}
function intro(kicker,title,desc,actions=''){return `<div class="page-intro"><div><div class="overline">${esc(kicker)}</div><h2>${esc(title)}</h2><p>${esc(desc)}</p></div><div class="actions">${actions}</div></div>`}
function metric(label,value,hint){return `<div class="stat"><div class="label">${esc(label)}</div><div class="value">${esc(value)}</div><div class="hint">${esc(hint)}</div></div>`}
function companyTable(items){return !items.length?empty('No matching companies','Run discovery or add an organisation. Only real records appear here.'):table(['Company','Sector / location','Qualification','Contact','Next step',''],items.map(x=>{const c=byCo('aurel_contacts',x.id);return `<tr><td><a href="#" data-action="company" data-id="${x.id}">${esc(x.trading_name||x.legal_name)}</a><div class="small muted">${esc(x.company_number||'Manual prospect')}</div></td><td>${esc(x.sector)}<div class="small muted">${esc(x.location||'Unknown')}</div></td><td>${pill(x.status)}<div class="small muted">Fit ${x.fit_score}/100</div></td><td>${c.length} contact${c.length===1?'':'s'}</td><td>${esc(short(x.opportunity_hypothesis||'Research and qualify',58))}</td><td><button class="btn" data-action="company" data-id="${x.id}">Open</button></td></tr>`}).join(''))}
function body(){
 if(toolsByView.has(state.view))return '<div id="ops-root" class="stack"><p role="status">Opening workspace…</p></div>';
 if(state.view==='january')return '<div id="ops-root" class="stack"><p role="status">Loading January review…</p></div>';
 if(state.view==='conversations')return '<div id="ops-root" class="stack"><p role="status">Loading conversations…</p></div>';
 if(opViews.includes(state.view))return '<div id="ops-root" class="stack"><p role="status">Loading workspace…</p></div>';
 if(state.view==='kit')return kit.render();
 if(state.view==='mailboxes')return `<div id="maildesk-root">${mailroom.render()}</div>`;
 if(state.view==='conversion'&&isAdmin())return `<div id="conversion-root">${report.render()}</div>`;
 if(state.view==='intelligence'&&isAdmin())return `<div id="intel-root">${intel.render()}</div>`;
 if(state.view==='trades'||state.member?.role==='caller')return desk.render();
 const c=rows('aurel_companies'),o=rows('aurel_outreach'),tasks=rows('aurel_tasks'),op=rows('aurel_opportunities'),inbound=rows('aurel_inbound');
 if(state.view==='dashboard'){
  const today=new Date().toLocaleDateString('en-CA',{timeZone:'Europe/London'});const run=rows('aurel_discovery_runs').find(x=>x.run_date===today);
  return intro('Business growth intelligence','Previous campaigns','Identify revenue opportunities, operational savings and time returned. Real records only; no fabricated results.',`<button class="btn" data-nav="companies">View prospects</button><button class="btn primary" data-action="new-company">+ Add prospect</button>`)+
  `<div class="stats">${metric('Researched prospects',c.length,'Recent records outside the January queue')}${metric('Awaiting outreach approval',o.filter(x=>x.status==='draft').length,'No automatic sending')}${metric('Inbound replies',inbound.length,'Captured by Gmail detector')}${metric('Pipeline value',money(op.reduce((s,x)=>s+Number(x.estimated_project_gbp||0),0)),'Estimated project revenue, not booked')}</div>
  <div class="two-col"><section class="panel"><div class="panel-top"><h3>Priority actions</h3><button class="btn" data-nav="tasks">Full To-Do →</button></div>${tasks.filter(x=>x.status!=='done'&&x.status!=='cancelled').length?`<ul class="mini-list">${tasks.filter(x=>x.status==='open'||x.status==='doing').slice(0,6).map(x=>`<li><div class="topline"><strong>${esc(x.title)}</strong>${pill(x.priority)}</div><p>${esc(co(x.company_id).legal_name||'General')} · Due ${date(x.due_at)}</p></li>`).join('')}</ul>`:empty('All clear','Reply tasks and follow-ups will appear automatically when connected.')}</section>
  <section class="panel"><div class="panel-top"><h3>Daily discovery</h3><button class="btn" data-nav="research">Research desk →</button></div><div style="font-size:33px;font-weight:760">${run?.added??0}<span style="font-size:16px;color:#98a4ae"> / 15</span></div><div class="progressbar"><div style="width:${Math.min(100,(run?.added??0)/15*100)}%"></div></div><p class="muted">UK trade records found today. Weekdays only. Unverified company contact details are never guessed.</p><p>${pill(run?.status||'not_started')}</p><button class="btn primary" data-action="discover">Run company discovery</button></section></div>
  <section class="panel"><div class="panel-top"><h3>Recently discovered organisations</h3><button class="btn" data-nav="companies">See all →</button></div>${companyTable(c.slice(0,6))}</section>`;
 }
 if(state.view==='companies'){
  const q=state.query.toLowerCase();const items=c.filter(x=>(x.legal_name+' '+x.trading_name+' '+x.location+' '+x.company_number+' '+x.sector).toLowerCase().includes(q)).filter(x=>state.filter==='all'||x.status===state.filter);
  return intro('Prospecting','Discover. Qualify. Convert.','Evidence-led company research across industries. January firms have their own Trade calls tab.',`<button class="btn" data-action="export">Export CSV</button><button class="btn primary" data-action="new-company">+ Add company</button>`)+`<div class="section-tools"><input class="search" id="company-search" placeholder="Search company, location or number…" value="${esc(state.query)}"><select class="search" id="company-filter"><option value="all">All statuses</option>${['discovered','researching','qualified','contacted','engaged','disqualified'].map(x=>`<option ${x===state.filter?'selected':''}>${x}</option>`).join('')}</select></div><div class="panel">${companyTable(items)}</div>`;
 }
 if(state.view==='outreach'){
  const items=[...o].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
  return intro('Human-approved outreach','Messages that earn meetings','Every email is reviewed by a person. No unauthorised or automatic sending.',`<button class="btn" data-action="replies">Sync replies</button><button class="btn primary" data-action="new-outreach">+ Compose email</button>`)+`<div class="panel"><div class="callout warning" style="margin-bottom:18px">Outbound sending is ${settings('outreach').enabled?'configured as enabled':'OFF by default'}. An approved message is not sent until a director explicitly clicks Send and the verified Aurel Gmail integration is connected.</div>${!items.length?empty('No emails in the queue','Create a qualified company and verified contact, then compose your first personalised draft.'):table(['Business / recipient','Subject','Status','Approved','Actions'],items.map(x=>`<tr><td><strong>${esc(co(x.company_id).trading_name||co(x.company_id).legal_name||'Unknown')}</strong><div class="small muted">${esc(contact(x.contact_id).email||'')}</div></td><td>${esc(short(x.subject,58))}</td><td>${pill(x.status)}</td><td>${x.approved_at?date(x.approved_at):'—'}</td><td><button class="btn" data-action="view-email" data-id="${x.id}">Review</button></td></tr>`).join(''))}</div>`;
 }
 if(state.view==='tasks'){
  const items=[...tasks].sort((a,b)=>Number(a.status==='done')-Number(b.status==='done')||new Date(a.due_at||'9999')-new Date(b.due_at||'9999'));
  const pending=desk.mailTasks();
  const tradeTasks=pending.length?`<section class="panel"><div class="panel-top"><h3>Trade follow-ups · ${pending.length}</h3><button class="btn" data-nav="mailboxes">Review in Mailboxes</button></div><ul class="mini-list">${pending.map(r=>`<li><strong>${esc(r.name)} · ${esc(r.owner)}</strong><p>${r.task==='Reply'?'Review reply':'Call after email · '+esc(r.gate)} · ${date(r.due)}</p><button class="btn" data-open-call="${esc(r.id)}">Open record</button></li>`).join('')}</ul></section>`:'';
  return intro('Action centre','Every response becomes an action','Review trade email replies and three-day call reminders in Mailboxes & tasks. See Trade calls for scheduled callbacks.',`<button class="btn" data-nav="mailboxes">Trade follow-ups</button><button class="btn" data-action="replies">Sync Gmail replies</button><button class="btn primary" data-action="new-task">+ New task</button>`)+tradeTasks+`<div class="panel">${!items.length?empty('No other tasks','Actions from conversations and manual follow-ups will land here.'):table(['Task / company','Priority','Due','Status',''],items.map(x=>`<tr><td><strong>${esc(x.title)}</strong><div class="small muted">${esc(co(x.company_id).legal_name||'General')} ${x.description?'· '+esc(short(x.description,70)):''}</div></td><td>${pill(x.priority)}</td><td>${date(x.due_at)}</td><td>${pill(x.status)}</td><td><button class="btn" data-action="toggle-task" data-id="${x.id}">${x.status==='done'?'Reopen':'Mark done'}</button></td></tr>`).join(''))}</div>`;
 }
 if(state.view==='pipeline'){
  const active=stages.filter(s=>s!=='lost'&&s!=='contract_won');
  return intro('Audit to contract','The consultancy pipeline','Move every opportunity from an introductory call through audit, pilot and retained engagement.',`<button class="btn primary" data-action="new-opportunity">+ New opportunity</button>`)+`<div class="stats">${metric('Open opportunities',op.filter(x=>!['contract_won','lost'].includes(x.stage)).length,'Active pipeline')}${metric('Paid audits won',op.filter(x=>['audit_won','auditing','pilot_proposed','pilot_running','contract_proposed','contract_won'].includes(x.stage)).length,'Conversion to diagnostic')}${metric('Contract wins',op.filter(x=>x.stage==='contract_won').length,'Confirmed won stage')}${metric('Potential monthly retainers',money(op.reduce((s,x)=>s+Number(x.estimated_monthly_gbp||0),0)),'Uncommitted estimates')}</div><div class="stage-grid">${active.map(stage=>`<div class="stage"><h4>${esc(stage.replaceAll('_',' '))}<span>${op.filter(x=>x.stage===stage).length}</span></h4>${op.filter(x=>x.stage===stage).map(x=>`<div class="stage-item"><strong>${esc(x.title)}</strong><p>${esc(co(x.company_id).legal_name||'')}<br>${money(x.estimated_project_gbp)} project</p><select data-stage="${x.id}">${stages.map(v=>`<option value="${v}" ${x.stage===v?'selected':''}>${esc(v.replaceAll('_',' '))}</option>`).join('')}</select><button class="btn" style="margin-top:8px" data-action="edit-opportunity" data-id="${x.id}">Details</button></div>`).join('')||'<p class="hint">No opportunities yet</p>'}</div>`).join('')}</div>`;
 }
 if(state.view==='calls'){
  const items=op.filter(x=>x.call_at).sort((a,b)=>new Date(a.call_at)-new Date(b.call_at));
  return intro('Meetings','Booked calls & discovery','Use Trade calls for January reviews and callbacks.',`<button class="btn primary" data-action="book-call">+ Record booked call</button>`)+`<section class="panel">${!items.length?empty('No calls booked','When a prospect agrees a time, record it here. No fabricated calendar bookings.'):table(['Company','Appointment','Opportunity','Status',''],items.map(x=>`<tr><td><strong>${esc(co(x.company_id).legal_name||'')}</strong></td><td>${new Date(x.call_at).toLocaleString('en-GB')}</td><td>${esc(x.title)}</td><td>${pill(x.stage)}</td><td><button class="btn" data-action="edit-opportunity" data-id="${x.id}">Open</button></td></tr>`).join(''))}</section>`;
 }
 if(state.view==='research'){
  const runs=[...rows('aurel_discovery_runs')].sort((a,b)=>new Date(b.started_at)-new Date(a.started_at));
  return intro('Company intelligence','Commercial opportunity research desk','Companies House is the initial verified lead source. Research is evidence-led, not fabricated.',`<button class="btn primary" data-action="discover">Discover up to 15 leads</button>`)+`<div class="two-col"><section class="panel"><h3>Discovery specification</h3><p class="muted">Active UK trade contractors. Core searches cover electrical, plumbing, heating, building and renovation. Secondary trades rotate. Discovery runs once per UK working day and aims for 15 new unique businesses.</p><div class="callout">Finding 15 qualified companies is a target, not a guarantee. A genuine shortfall is shown instead of filling the CRM with fake or irrelevant names.</div><p class="muted">Company email, decision-maker and business problem must be sourced separately and reviewed before being used for outreach.</p></section><section class="panel"><h3>Integration readiness</h3><ul class="mini-list"><li><div class="topline"><strong>Companies House search</strong>${pill('awaiting_credentials')}</div><p>Requires server-side API key.</p></li><li><div class="topline"><strong>Website enrichment</strong>${pill('manual_review')}</div><p>Find published contact addresses with source URLs. Never auto-verify.</p></li><li><div class="topline"><strong>Aurel Gmail reply sync</strong>${pill('awaiting_credentials')}</div><p>Needs dedicated OAuth credentials and an approved account.</p></li></ul></section></div><section class="panel"><h3>Discovery runs</h3>${!runs.length?empty('Not run yet','No production research has been performed.'):table(['Date','Added','Target','Status'],runs.map(r=>`<tr><td>${esc(r.run_date)}</td><td>${r.added}</td><td>${r.target}</td><td>${pill(r.status)}</td></tr>`).join(''))}</section>`;
 }
 if(state.view==='settings'){
  const s=settings('outreach'),d=settings('discovery');return intro('System configuration','Aurel operations · sending locked','Credentials are stored server-side. Do not put Gmail tokens or database service keys in the browser.',`<button class="btn" data-action="logout">Sign out</button>`)+`<section class="panel"><h3>Account & roles</h3><p>Signed in as <strong>${esc(state.session?.user?.email||'—')}</strong> · ${pill(state.member?.role||'unknown')}</p><p class="hint">Only director/admin members may approve outreach or call privileged Edge Functions.</p></section><form class="panel" data-form="settings"><h3>Outreach safety</h3><div class="inline-grid">${f('Sender identity (fixed)','sender','email','sam@aurelgroup.ai','readonly')}${f('Daily sending cap (max 15)','cap','number',s.daily_send_limit||15,'min="1" max="15"')}</div><label class="field toggle-row"><input type="checkbox" name="send_enabled" ${s.enabled?'checked':''} ${!isAdmin()?'disabled':''}>Enable individually approved manual sending after Gmail credentials are verified</label><p class="hint">Enabling this does not schedule automatic mail. Each email still requires approval and a separate explicit Send action. The server independently verifies the Aurel mailbox.</p><h3>Discovery</h3><label class="field toggle-row"><input type="checkbox" name="discovery_enabled" ${d.enabled?'checked':''} ${!isAdmin()?'disabled':''}>Enable scheduled weekday discovery (once the GitHub workflow and key are configured)</label>${isAdmin()?'<div class="actions"><button type="submit" class="btn primary">Save settings</button></div>':''}</form>`;
 }
 return empty('Not found','Choose another section.');
}
function render(){app.innerHTML=shell()}
function authPage(message=''){app.innerHTML=`<div class="auth-bg"><section class="auth-panel"><div class="brand">AUREL <span>GROUP</span></div><h1>Aurel Sales Pro</h1><p>Sign in for today’s priorities, website enquiries and trade research. All outreach is on hold.</p>${message?`<div class="callout warning">${esc(message)}</div>`:''}<form data-form="login">${f('Your Aurel business email','email','email','','required autocomplete="email" placeholder="sam@aurelgroup.ai"')}${formButtons('Email me a sign-in link')}</form><p class="hint">Authorised staff only. Use your own approved Aurel mailbox.</p></section></div>`;}
let loadVersion=0;
async function load(){const request=++loadVersion;if(!db){app.innerHTML='<div class="auth-bg"><div class="auth-panel"><div class="brand">AUREL <span>GROUP</span></div><h1>Configuration required</h1><p>The Aurel database is not connected. Set <code>public/config.js</code> with the new Supabase project URL and its publishable key. Private credentials must remain server-side.</p></div></div>';return;}
 const {data:{session}}=await db.auth.getSession();if(request!==loadVersion)return;state.session=session;
 if(!session){clearExtras();intel.clear();desk.clear();state.data={};state.member=null;state.view='today';authPage();return;}
 let access;
 try{access=await desk.refresh();if(request!==loadVersion)return}catch(err){if(request!==loadVersion)return;clearExtras();intel.clear();desk.clear();state.data={};state.member=null;authPage('Could not open this trade workspace. Check your approved login or retry.');return}
 if(toolsByView.has(state.view)){
  if(!access.admin&&!personalViews.includes(state.view)){state.view='today';history.replaceState(null,'',location.pathname+location.search+'#today')}
  else{
   workspaceTool?.stop();
   state.member={role:access.admin?'director':'caller'};state.data={};render();
   const root=document.querySelector('#ops-root');
   if(state.view==='practice'){
     root.innerHTML='<section class="panel stack v-review"><p>Fictional exercise · No changes to Sales Pro</p><div data-lab></div></section>';
     workspaceTool=rehearsal({root:root.querySelector('[data-lab]'),esc,notify});
     const panel=root.querySelector('details');if(panel)panel.open=true;
   }else workspaceTool=toolsByView.get(state.view)({root,db,esc,notify,initial:kitId});
   kitId=undefined;return;
  }
 }
 if(state.view==='january'){
  january?.stop();
  state.member={role:access.admin?'director':'caller'};state.data={};render();
  january=januaryReview({root:document.querySelector('#ops-root'),db,esc,notify,safeUrl});
  return;
 }
 if(state.view==='conversations'){
  conversations?.stop();
  state.member={role:access.admin?'director':'caller'};state.data={};render();
  conversations=conversationDesk({root:document.querySelector('#ops-root'),db,esc,notify,initial:kitId});
  kitId=undefined;return;
 }
 if(opViews.includes(state.view)&&(access.admin||personalViews.includes(state.view))){
  state.member={role:access.admin?'director':'caller'};state.data={};render();
  await ops.start(state.view,access.me,kitId);kitId=undefined;return;
 }
 if(['kit','mailboxes'].includes(state.view)||(state.view==='conversion'&&access.admin)){
  state.member={role:access.admin?'director':'caller'};state.data={};render();
  if(state.view==='kit'){const id=kitId;kitId=undefined;await kit.start(id)}
  else if(state.view==='conversion')report.start();
  else {
   mailroom.start();
   const result=new URLSearchParams(location.search).get('mailbox');
   if(result){history.replaceState(null,'',location.pathname+'#mailboxes');if(result!=='connected')notify('Could not link Google. Check the address and permissions.',true)}
  }
  return;
 }
 if(!access.admin){state.member={role:'caller'};state.view='trades';state.data={};render();return}
 if(state.view==='intelligence'){state.member={role:'director'};intel.clear();render();intel.start();return}
 if(state.view==='trades'){state.member={role:'director'};render();return}
 const mem=await db.from('aurel_members').select('role').eq('user_id',session.user.id).maybeSingle();
 if(request!==loadVersion)return;
 if(mem.error||!mem.data){authPage('You are authenticated but have not yet been added to the Aurel Sales Pro members table. Ask a director to activate your account.');return;}
 state.member=mem.data;
 const orderBy={aurel_research:'discovered_at',aurel_inbound:'received_at',aurel_discovery_runs:'started_at',aurel_settings:'updated_at'};
 const data=await Promise.all(T.map(async t=>{let query=db.from(t).select('*');if(t==='aurel_companies')query=query.or('source.is.null,source.neq.aurel_trades_jan27');const q=await query.order(orderBy[t]||'created_at',{ascending:false}).limit(500);return[t,q]}));
 if(request!==loadVersion)return;
 const errors=data.filter(([,r])=>r.error).map(([t,r])=>t+': '+r.error.message);
 if(errors.length)notify('Some data could not load: '+errors.slice(0,2).join('; '),true);
 state.data=Object.fromEntries(data.map(([t,r])=>[t,r.data||[]]));render();
}
async function modify(table,mode,payload,id){let req=db.from(table);if(mode==='insert')req=req.insert(payload);else if(mode==='update')req=req.update(payload).eq('id',id);else if(mode==='upsert')req=req.upsert(payload);const result=await req.select();if(result.error)throw result.error;return result.data?.[0]}
async function functionCall(name,payload={}){const {data:{session}}=await db.auth.getSession();if(!session)throw new Error('Session expired. Sign in again.');const res=await fetch(`${config.supabaseUrl}/functions/v1/${name}`,{method:'POST',headers:{'Content-Type':'application/json',apikey:config.supabaseAnonKey,Authorization:'Bearer '+session.access_token},body:JSON.stringify(payload)});const data=await res.json().catch(()=>({error:'No JSON response'}));if(!res.ok||data.ok===false)throw new Error(data.error||'Function failed');return data}
async function refresh(msg){close();await load();if(msg)notify(msg)}
function newCompany(){open('Add business prospect',`<form data-form="new-company"><div class="inline-grid">${f('Company name','legal_name','text','','required')}${f('Companies House number (optional)','company_number')}</div><div class="inline-grid">${f('Website','website','url','','placeholder="https://"')}${f('Town / region','location')}</div>${sel('Company type','company_type',['limited','llp','sole_trader','partnership','unknown'],'unknown')}${f('Sector / industry','sector','text','unclassified')}${ta('Commercial opportunity / research notes','opportunity_hypothesis')}${formButtons('Create prospect')}</form>`)}
function companyModal(id){const p=co(id);if(!p.id)return;const contacts=byCo('aurel_contacts',id);const research=byCo('aurel_research',id);const opps=byCo('aurel_opportunities',id);open(p.trading_name||p.legal_name,`<div class="detail-header"><div class="small muted">${esc(p.company_number||'Manual record')} · ${esc(p.location||'Location not researched')}</div><h3>${esc(p.legal_name)}</h3><div class="actions">${pill(p.status)}<span class="pill">${p.fit_score}/100 fit</span>${p.website?`<a class="btn" href="${esc(safeUrl(p.website))}" target="_blank" rel="noopener noreferrer">Website ↗</a>`:''}${p.source_url?`<a class="btn" href="${esc(safeUrl(p.source_url))}" target="_blank" rel="noopener noreferrer">Source ↗</a>`:''}</div></div>
 <div class="actions"><button type="button" class="btn primary" data-action="add-contact" data-id="${id}">+ Contact</button><button type="button" class="btn" data-action="edit-company" data-id="${id}">Edit / qualify</button><button type="button" class="btn" data-action="research-site" data-id="${id}">Website enrichment</button><button type="button" class="btn" data-action="add-research" data-id="${id}">+ Evidence</button><button type="button" class="btn" data-action="compose" data-id="${id}">Compose email</button></div>
 <h3>Decision-makers & contacts</h3>${contacts.length?`<ul class="mini-list">${contacts.map(c=>`<li><div class="topline"><strong>${esc(c.full_name)}</strong>${pill(c.email_status)}</div><p>${esc(c.job_title||'Role unknown')} · ${esc(c.email||'No email')} · ${esc(c.lawful_basis)} <button type="button" class="btn" data-action="edit-contact" data-id="${c.id}">Verify / edit</button></p></li>`).join('')}</ul>`:empty('No contacts verified','Find and source a decision-maker before outreach.')}
 <h3>Evidence & commercial signals</h3>${research.length?`<ul class="mini-list">${research.map(x=>`<li><strong>${esc(short(x.claim,180))}</strong><p>${x.verified?'Reviewed evidence':'Unverified'} · <a href="${esc(safeUrl(x.evidence_url))}" rel="noreferrer noopener" target="_blank">Original source ↗</a></p></li>`).join('')}</ul>`:empty('No source-backed intelligence','Add an observed fact, its source URL and verification state.')}
 <h3>Opportunity notes</h3><p class="muted">${esc(p.opportunity_hypothesis||'No commercial hypothesis recorded.')}</p><p class="hint">${opps.length} linked opportunities · ${p.do_not_contact?'Do not contact flagged':'Not currently suppressed at company level'}</p>`)}
function editCompany(id){const p=co(id);open('Qualify / edit business',`<form data-form="edit-company" data-id="${id}">${f('Legal name','legal_name','text',p.legal_name,'required')}<div class="inline-grid">${f('Trading name','trading_name','text',p.trading_name)}${f('Website','website','url',p.website)}</div>${f('Location','location','text',p.location)}${sel('Company type','company_type',['limited','llp','sole_trader','partnership','unknown'],p.company_type)}${f('Sector / industry','sector','text',p.sector||'unclassified')}${sel('Status','status',['discovered','researching','qualified','contacted','engaged','disqualified'],p.status)}${f('Fit score / 100','fit_score','number',p.fit_score,'min="0" max="100"')}${ta('Commercial opportunity hypothesis','opportunity_hypothesis',p.opportunity_hypothesis)}${ta('Internal notes','notes',p.notes)}<label class="field toggle-row"><input name="do_not_contact" type="checkbox" ${p.do_not_contact?'checked':''}>Do not contact this business</label>${formButtons()}</form>`)}
function addContact(companyId,existing=null){const c=existing||{};open(existing?'Verify / update contact':'Add a sourced contact',`<form data-form="${existing?'edit-contact':'new-contact'}" data-id="${existing?.id||''}" data-company="${companyId}"><div class="inline-grid">${f('Full name','full_name','text',c.full_name,'required')}${f('Job title / role','job_title','text',c.job_title)}</div><div class="inline-grid">${f('Email address','email','email',c.email)}${f('Telephone','phone','tel',c.phone)}</div>${sel('Email verification','email_status',['unverified','verified','bounced','invalid'],c.email_status||'unverified')}${sel('Lawful basis / PECR classification','lawful_basis',['unassessed','corporate_b2b','consent'],c.lawful_basis||'unassessed')}${f('Consent timestamp if applicable (ISO)','consent_at','datetime-local',c.consent_at?c.consent_at.slice(0,16):'')}${f('Evidence URL for identity / email','evidence_url','url',c.evidence_url)}${ta('Notes','notes',c.notes)}<label class="field toggle-row"><input name="decision_maker" type="checkbox" ${c.decision_maker?'checked':''}>Decision-maker</label><div class="callout warning">Do not mark guessed emails as verified. Sole traders require appropriate consent before marketing email. Each record needs an identifiable evidence source.</div>${formButtons(existing?'Update contact':'Add contact')}</form>`)}
function addEvidence(companyId){open('Add sourced intelligence',`<form data-form="add-research" data-company="${companyId}">${ta('Observed business fact / relevant opportunity','claim','','required')}${f('Evidence URL','evidence_url','url','','required')}${sel('Evidence type','evidence_type',['public_web','company_filing','case_study','meeting_notes','other'],'public_web')}<label class="field toggle-row"><input name="verified" type="checkbox">I have reviewed this source</label>${formButtons('Save evidence')}</form>`)}
function outreachForm(companyId=''){const p=co(companyId);const elig=rows('aurel_contacts').filter(c=>(!companyId||companyId===c.company_id)&&co(c.company_id).id&&c.email&&c.email_status==='verified'&&!co(c.company_id).do_not_contact&&c.lawful_basis!=='unassessed');
 const valid=elig.filter(c=>!['sole_trader','partnership','unknown'].includes(co(c.company_id).company_type)||c.lawful_basis==='consent');
 if(!valid.length){notify('No verified, compliant decision-maker contacts. Complete enrichment and compliance checks first.',true);return;}
 const first=valid[0];
 const draft=(c)=>{const p=co(c.company_id);
  return `Hi ${c.full_name.split(' ')[0]},\n\nIs there a job at ${p.trading_name||p.legal_name} that keeps coming back to you after you thought it was finished?\n\nAt Aurel Group we help teams sort out recurring problems that cost time or hold up payment. If something comes to mind, would a free 20–30 minute Business Performance Review be useful? We can look at one example and suggest a practical first step.\n\nBest,\nSam Tuppen\nAurel Group\nsam@aurelgroup.ai\nhttps://aurelgroup.ai/privacy\n\nTo opt out, just reply and let me know.`;};
 open('Compose Aurel outreach',`<form data-form="compose"><label class="field">Recipient<select name="contact_id" id="compose-contact">${valid.map(c=>`<option value="${c.id}" ${c.id===first.id?'selected':''}>${esc(c.full_name)} — ${esc(co(c.company_id).legal_name)} (${esc(c.email)})</option>`).join('')}</select></label>${f('Subject','subject','text',`An idea for ${co(first.company_id).trading_name||co(first.company_id).legal_name}`,'required')}${ta('Personalised email — please read and revise','body',draft(first),'rows="16" required')}<div class="callout warning">This drafts only. No message is sent or approved automatically. Evidence, legal basis and contact details must be checked by a person.</div>${formButtons('Save as draft')}</form>`);
}
modal.addEventListener('change',e=>{
 if(e.target.id!=='compose-contact')return;
 const c=contact(e.target.value),form=e.target.form;
 form.elements.subject.value='A question for '+(co(c.company_id).trading_name||co(c.company_id).legal_name);
 form.elements.body.value='';form.elements.body.focus();notify('Write a fresh message for the selected recipient.');
});
function reviewEmail(id){const e=rows('aurel_outreach').find(x=>x.id===id);if(!e)return;
 open('Review outbound email',`<p class="muted"><strong>To:</strong> ${esc(contact(e.contact_id).email)} · <strong>Company:</strong> ${esc(co(e.company_id).legal_name)}</p><p><strong>Subject:</strong> ${esc(e.subject)}</p><pre>${esc(e.body)}</pre><p>Status: ${pill(e.status)} · ${e.approved_at?'Approved '+date(e.approved_at):'Awaiting approval'}</p>${e.last_error?`<div class="callout warning">${esc(e.last_error)}</div>`:''}
 <div class="actions"><strong>Outreach held · use Draft review for priority firms</strong>${['draft','approved'].includes(e.status)?`<button class="btn danger" type="button" data-action="cancel-email" data-id="${id}">Cancel message</button>`:''}</div>`)
}
function newTask(){open('Add To-Do',`<form data-form="new-task">${f('Action','title','text','','required')}${ta('Description','description')}${sel('Priority','priority',['normal','high','low'],'normal')}${f('Due date','due_at','date','')}${sel('Business','company_id',['',...rows('aurel_companies').map(x=>x.id)],'').replace(/<option value="([^"]+)">[^<]*<\/option>/g,(s,id)=>`<option value="${id}">${esc(co(id).legal_name||'General')}</option>`)}${formButtons()}</form>`)}
function newOpportunity(existing=null,booking=false){const x=existing||{};if(!rows('aurel_companies').length){notify('Add a business first',true);return;}
 open(booking?'Record booked call':existing?'Opportunity details':'Create an opportunity',`<form data-form="${existing?'edit-opportunity':'new-opportunity'}" data-id="${x.id||''}">${f('Opportunity title','title','text',x.title||'Commercial Improvement Opportunity','required')}<label class="field">Company<select name="company_id">${rows('aurel_companies').map(c=>`<option value="${c.id}" ${c.id===x.company_id?'selected':''}>${esc(c.legal_name)}</option>`).join('')}</select></label>${sel('Pipeline stage','stage',stages,booking?'call_booked':x.stage||'discovery')}<div class="inline-grid">${f('Audit value (£)','estimated_audit_gbp','number',x.estimated_audit_gbp||0,'min="0"')}${f('Project value (£)','estimated_project_gbp','number',x.estimated_project_gbp||0,'min="0"')}${f('Monthly retainer potential (£)','estimated_monthly_gbp','number',x.estimated_monthly_gbp||0,'min="0"')}${f('Meeting time','call_at','datetime-local',x.call_at?x.call_at.slice(0,16):'')}</div>${f('Meeting link','meeting_link','url',x.meeting_link)}${f('Next action','next_action','text',x.next_action)}${ta('Notes','notes',x.notes)}${formButtons(existing?'Update opportunity':'Save opportunity')}</form>`);
}
async function action(name,id){
 if(name?.startsWith('tr-'))return desk.action(name.slice(3),id);
 if(state.member?.role==='caller'&&!['close','menu','logout'].includes(name))throw Error('Caller access only.');
 if(name==='close'){close();return;}if(name==='menu'){const s=document.querySelector('#sidebar');const shown=s.classList.toggle('open');const b=document.querySelector('.mobile-menu');b.setAttribute('aria-expanded',String(shown));(shown?s.querySelector('.ops-menu-close'):b).focus();return;}if(name==='logout'){if(!allowLeave())return;loadVersion++;clearExtras();intel.clear();desk.clear();app.innerHTML='';state.data={};const res=await db.auth.signOut();if(res?.error){authPage('Could not finish sign-out. Please retry.');return}state.session=null;await load();return;}
 if(name==='new-company'){newCompany();return;}if(name==='company'){companyModal(id);return;}if(name==='edit-company'){editCompany(id);return;}if(name==='add-contact'){addContact(id);return;}if(name==='edit-contact'){const c=contact(id);addContact(c.company_id,c);return;}if(name==='add-research'){addEvidence(id);return;}
 if(name==='compose'){outreachForm(id);return;}if(name==='new-outreach'){outreachForm();return;}if(name==='view-email'){reviewEmail(id);return;}if(name==='new-task'){newTask();return;}if(name==='new-opportunity'){newOpportunity();return;}if(name==='book-call'){newOpportunity(null,true);return;}if(name==='edit-opportunity'){newOpportunity(rows('aurel_opportunities').find(x=>x.id===id));return;}
 if(['approve-email','send-email'].includes(name)){notify('Outreach is on hold.');return;}
 if(name==='approve-email'){
   if(!isAdmin())throw new Error('Director/admin approval required');
   if(!confirm('Approve this exact email for manual sending? This DOES NOT send it.'))return;
   await modify('aurel_outreach','update',{status:'approved',approved_by:state.session.user.id,approved_at:new Date().toISOString()},id);await refresh('Email approved. No message sent.');return;
 }
 if(name==='send-email'){
   if(!confirm('Send this approved email NOW from the connected Aurel Gmail mailbox?'))return;
   const r=await functionCall('aurel-mailer',{outreach_id:id});await refresh('Gmail send confirmed: '+r.status);return;
 }
 if(name==='cancel-email'){await modify('aurel_outreach','update',{status:'cancelled'},id);await refresh('Email cancelled');return;}
 if(name==='toggle-task'){const t=rows('aurel_tasks').find(x=>x.id===id);await modify('aurel_tasks','update',{status:t.status==='done'?'open':'done'},id);await load();notify('Task updated');return;}
 if(name==='discover'){if(!confirm('Run Companies House discovery for today? It will only save active UK trade companies for research and will not email anyone.'))return;const r=await functionCall('aurel-discover');await load();notify(r.skipped||`${r.added||0} new UK trade companies discovered`);return;}
 if(name==='replies'){const r=await functionCall('aurel-replies');await load();notify(`Reply check complete. ${r.matched} new replies matched, ${r.checked} checked.`);return;}
 if(name==='research-site'){
   const r=await functionCall('aurel-research',{company_id:id});open('Public website findings',`<p>Source: <a href="${esc(safeUrl(r.source_url))}" target="_blank" rel="noreferrer">${esc(r.source_url)}</a></p><p><strong>Page title:</strong> ${esc(r.page_title||'Not found')}</p><h3>Published email addresses (unverified)</h3>${r.emails?.length?`<ul>${r.emails.map(s=>`<li>${esc(s)}</li>`).join('')}</ul>`:empty('No address visible','Try finding a public contact or leadership page.') }<div class="callout warning">Research only; every contact requires a source, decision-maker identification and compliance review before outreach.</div><button class="btn" data-action="add-contact" data-id="${id}">Add verified contact manually</button>`);return;
 }
 if(name==='export'){
  const data=rows('aurel_companies');const keys=['legal_name','company_number','website','sector','location','status','fit_score','source_url'];const csv=[keys.join(','),...data.map(x=>keys.map(k=>'"'+String(x[k]??'').replaceAll('"','""')+'"').join(','))].join('\r\n');const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));link.download='aurel-prospects.csv';link.click();URL.revokeObjectURL(link.href);return;
 }
}
const values=form=>Object.fromEntries(new FormData(form));
async function submit(form){const type=form.dataset.form;const v=values(form);const id=form.dataset.id;const cid=form.dataset.company;
 if(type.startsWith('tr-'))return desk.submit(form,v);
 if(state.member?.role==='caller'&&type!=='login')throw Error('Caller access only.');
 if(type==='login'){const result=await db.auth.signInWithOtp({email:v.email,options:{emailRedirectTo:location.origin+location.pathname}});if(result.error)throw result.error;notify('Check your email for a sign-in link');return;}
 if(type==='new-company'){const {legal_name,company_number,website,location,company_type,sector,opportunity_hypothesis}=v;await modify('aurel_companies','insert',{legal_name,company_number:company_number||null,website:website||null,location,company_type,sector:sector?.trim()||'unclassified',opportunity_hypothesis,source:'manual'});await refresh('Company added');return;}
 if(type==='edit-company'){const p={...v,fit_score:Number(v.fit_score||0),website:v.website||null,trading_name:v.trading_name||null,do_not_contact:!!v.do_not_contact};await modify('aurel_companies','update',p,id);await refresh('Company updated');return;}
 if(type==='new-contact'||type==='edit-contact'){
  if(v.email_status==='verified'&&!v.evidence_url)throw new Error('Verified contacts require evidence URL');
  if(v.lawful_basis==='consent'&&!v.consent_at)throw new Error('A consent timestamp is required');
  const record={company_id:cid,full_name:v.full_name,job_title:v.job_title,email:v.email||null,phone:v.phone||null,decision_maker:!!v.decision_maker,email_status:v.email_status,lawful_basis:v.lawful_basis,evidence_url:v.evidence_url||null,consent_at:v.consent_at?new Date(v.consent_at).toISOString():null,notes:v.notes};
  await modify('aurel_contacts',type==='new-contact'?'insert':'update',type==='new-contact'?record:((({company_id,...rest})=>rest)(record)),id);await refresh('Contact saved');return;
 }
 if(type==='add-research'){await modify('aurel_research','insert',{company_id:cid,claim:v.claim,evidence_url:v.evidence_url,evidence_type:v.evidence_type,verified:!!v.verified,checked_at:v.verified?new Date().toISOString():null,created_by:state.session.user.id});await refresh('Evidence recorded');return;}
 if(type==='compose'){if(!v.body?.trim())throw Error('Enter a message for this recipient.');
  const c=contact(v.contact_id),p=co(c.company_id);if(p.do_not_contact||c.email_status!=='verified'||!c.email||c.lawful_basis==='unassessed')throw new Error('Recipient not cleared for outreach');
  await modify('aurel_outreach','insert',{company_id:c.company_id,contact_id:c.id,subject:v.subject,body:v.body,status:'draft'});await refresh('Personalised draft saved for approval');return;
 }
 if(type==='new-task'){await modify('aurel_tasks','insert',{title:v.title,description:v.description,priority:v.priority,company_id:v.company_id||null,due_at:v.due_at?new Date(v.due_at+'T12:00:00').toISOString():null});await refresh('Task added');return;}
 if(type==='new-opportunity'||type==='edit-opportunity'){
  const x={title:v.title,company_id:v.company_id,stage:v.stage,estimated_audit_gbp:Number(v.estimated_audit_gbp||0),estimated_project_gbp:Number(v.estimated_project_gbp||0),estimated_monthly_gbp:Number(v.estimated_monthly_gbp||0),call_at:v.call_at?new Date(v.call_at).toISOString():null,meeting_link:v.meeting_link||null,next_action:v.next_action,notes:v.notes};await modify('aurel_opportunities',type==='new-opportunity'?'insert':'update',x,id);await refresh('Opportunity recorded');return;
 }
 if(type==='settings'){
  if(!isAdmin())throw new Error('Director/admin role required');
  const x={...settings('outreach'),mode:'approval_gated',sender_email:'sam@aurelgroup.ai',daily_send_limit:Math.max(1,Math.min(15,Number(v.cap||15))),enabled:!!v.send_enabled};
  const d={...settings('discovery'),target_per_workday:15,country:'United Kingdom',sector:'trades',enabled:!!v.discovery_enabled};
  const a=await db.from('aurel_settings').upsert([{key:'outreach',value:x,updated_at:new Date().toISOString()},{key:'discovery',value:d,updated_at:new Date().toISOString()}]);if(a.error)throw a.error;await refresh('Settings saved');return;
 }
}
async function go(view,id,callId){
 if(state.member?.role==='caller'&&!personalViews.includes(view))return;
 if(!allowLeave())return;
 close();clearExtras();intel.clear();kitId=id;state.view=view;state.query='';state.filter='all';
 const hash={executive:'#executive',commercial:'#commercial',delivery:'#delivery',profile:'#profile',phoneplan:'#phoneplan',practice:'#practice',january:'#january',conversations:'#conversations',performance:'#performance',today:'#today',money:'#money',trades:'#trades',drafts:'#drafts',evidence:'#evidence',inbox:'#inbox',intelligence:'#enrichment',kit:'#playbook',mailboxes:'#mailboxes',conversion:'#conversion'}[view]||'';
 history.replaceState(null,'',location.pathname+location.search+hash);
 try{await load();if(state.view!==view)return;window.scrollTo(0,0);if(callId)await desk.action('detail',callId)}
 catch(err){notify(err.message,true)}
}
app.addEventListener('click',async e=>{
 const link=e.target.closest('[data-profile-firm],[data-commercial-deal]');
 if(link){e.preventDefault();if(link.dataset.profileFirm)await go('profile',link.dataset.profileFirm);else await go('commercial',link.dataset.commercialDeal);return}
 const talk=e.target.closest('[data-talk-firm]');
 if(talk){e.preventDefault();await go('conversations',talk.dataset.talkFirm);return}
 const navBtn=e.target.closest('[data-nav],[data-open-call]');if(navBtn){e.preventDefault();
  const callId=navBtn.dataset.openCall;
  await go(callId?'trades':navBtn.dataset.nav,null,callId);return;}
 const btn=e.target.closest('[data-action]');if(!btn)return;e.preventDefault();if(state.busy)return;
 state.busy=true;btn.disabled=true;try{await action(btn.dataset.action,btn.dataset.id)}catch(x){notify(x.message||String(x),true)}finally{state.busy=false;btn.disabled=false}
});
app.addEventListener('input',e=>{if(e.target.dataset.filter==='q'){desk.onFilter(e);return;}if(e.target.id==='company-search'){state.query=e.target.value;const a=document.activeElement,caret=a.selectionStart;document.querySelector('#content').innerHTML=body();const input=document.querySelector('#company-search');input.focus();input.setSelectionRange(caret,caret)}});
app.addEventListener('change',async e=>{if(e.target.dataset.filter){desk.onFilter(e);return;}if(e.target.id==='company-filter'){state.filter=e.target.value;document.querySelector('#content').innerHTML=body()}if(e.target.dataset.stage){try{await modify('aurel_opportunities','update',{stage:e.target.value},e.target.dataset.stage);await load();notify('Stage updated')}catch(x){notify(x.message,true)}}});
modal.addEventListener('click',async e=>{
 const link=e.target.closest('[data-profile-firm],[data-commercial-deal]');
 if(link){e.preventDefault();if(link.dataset.profileFirm)await go('profile',link.dataset.profileFirm);else await go('commercial',link.dataset.commercialDeal);return}
 const talk=e.target.closest('[data-talk-firm]');
 if(talk){e.preventDefault();await go('conversations',talk.dataset.talkFirm);return}
 const play=e.target.closest('[data-open-kit]');if(play){e.preventDefault();await go('kit',play.dataset.openKit);return}const btn=e.target.closest('[data-action]');if(!btn)return;e.preventDefault();try{await action(btn.dataset.action,btn.dataset.id)}catch(x){notify(x.message,true)}});
document.addEventListener('submit',async e=>{const form=e.target.closest('form[data-form]');if(!form)return;e.preventDefault();const b=form.querySelector('[type=submit]');if(b)b.disabled=true;try{await submit(form)}catch(x){notify(x.message||String(x),true)}finally{if(b)b.disabled=false}});
db?.auth.onAuthStateChange((_event,session)=>{if(session?.user?.id!==state.session?.user?.id){loadVersion++;clearExtras();intel.clear();desk.clear();state.data={};state.member=null;app.innerHTML='';setTimeout(load,0)}});
load();
