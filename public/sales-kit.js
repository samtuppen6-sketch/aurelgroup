// No phone numbers, mail links or local persistence. The Trade calls screen
// remains responsible for live call permissions, objections and outcome logging.
const tabs=['First call','Discovery','Free review','Proposal']
const fields={
 trading:['Trading name','Only if confirmed',100],
 notes:['Private working notes','Keep personal and sensitive details out of these notes.',1800],
 workflow:['Workflow','Which single process should we look at?',140],
 issue:['What the review uncovered','What happened on the last job? Describe the friction in their words.',1200],
 consequence:['Business impact','What waited, had to be redone or went unbilled?',800],
 process:['Current steps','Who hands what to whom? Which systems are involved?',900],
 improvement:['Recommended change','Start with the smallest change worth testing.',1000],
 measure:['Success measure','What is the baseline, target and test period? Who will check?',700],
 next:['Agreed next step','Record the action, responsible role and date. Leave blank until agreed.',500],
 volume:['Occurrences per week','Count',10],
 minutes:['Minutes each time','Time',10],
 weeks:['Working weeks per year','1–52',10],
 fraction:['Time saved (%)','0–100',10],
 rate:['Loaded hourly cost (£)','Optional',10],
 basis:['Source and limitations','Who confirmed the figures? What must be true for the estimate to hold?',700],
 scope:['Deliverables','List what the business will receive and how each item will be accepted.',1400],
 limits:['Exclusions and dependencies','Include access, permissions, third-party charges and client responsibilities.',900],
 timetable:['Timeline and handover','Give milestones, a test period, training and the support owner.',900],
 setup:['One-off fee (£)','Enter agreed draft figure',12],
 monthly:['Monthly fee (£)','Enter 0 if none',12],
 terms:['Commercial terms','Include VAT position, payment milestones, validity, minimum term and any other fees.',1000],
 decision:['Decision requested','What needs approval and what happens once approved?',500]
}
const numbers=new Set(['volume','minutes','weeks','fraction','rate','setup','monthly'])
const reviewFields=['workflow','issue','consequence','process','improvement','measure','next']
const proposalFields=['scope','limits','timetable','setup','monthly','terms','decision']
const examples=[
 [/plumb|heat|hvac|boiler|gas/i,'When an urgent job comes in while everyone’s out, who picks it up and confirms the slot?','Enquiry to booking','Count enquiries still unassigned by the end of a shift.'],
 [/electri|fire|security/i,'How do test results and sign-off get back to the office before a job can be invoiced?','Sign-off to invoice','Compare completion dates with the date the office received all paperwork.'],
 [/roof|build|renovat|construct/i,'If the scope changes on site, how do you get the extra work agreed and onto the final bill?','Variation to approval','Check which extras had written approval before work began.'],
 [/scaff/i,'How does the office hear that a job is ready to come down, and how does billing know when to stop?','Dismantling to final bill','Compare actual collection dates with hire close dates.'],
 [/clean|window|exterior/i,'When a site visit changes, how do the crew, customer and office know which schedule is current?','Schedule change to confirmation','Count changes that took a second call to confirm.'],
 [/.*/,'What happens to a quote after it goes out? How do you know who should follow up?','Quote to decision','Count open quotes with no named owner or next action.']
]
const objections=[
 ['“We’re too busy.”','I understand. Would another time suit you, or shall I leave it there?','Accept either answer. Only log a callback if they ask for one.'],
 ['“We already use a system.”','What still needs a spreadsheet or a phone call between the team and the office, if anything?','If it already works well, thank them and close.'],
 ['“Just send something.”','Of course. What would be most useful to cover?','Check what they requested. Record it in Trade calls for manual review. This pilot does not send email.'],
 ['“What does it cost?”','The review is free. If we spot a change worth making, we’ll set out the work, the costs and how you could measure it before you decide.','Avoid quoting a package or promising savings.'],
 ['“We tried automation before.”','What went wrong last time? Who had to pick up the pieces?','Ask what a small trial would need to prove and which decisions a person must retain.'],
 ['“I’m not the person for this.”','Which role looks after how jobs get from the team to the office?','Ask for the role. Use only an approved business line.'],
 ['“No thanks.” / “Don’t call again.”','Understood. Thanks for your time. Goodbye.','End the call. If they object to contact, record the objection immediately in Trade calls. Stop further outreach.']
]
const example={id:'',legal_name:'Practice business · fictional',trade:'Electrical',opener:'Billing',role:'the person who manages invoicing',gate:'Practice',signal:'A fictional contractor uses paper job sheets. Explore the handover before assuming a problem.'}
const sample=()=>({
 workflow:'Completed job to invoice',issue:'The office sometimes chases a missing certificate before raising the invoice.',
 process:'An engineer finishes the job. Office staff match the certificate to the job sheet, then prepare the invoice.',
 consequence:'Staff repeat calls and some completed jobs wait in the billing queue.',
 improvement:'Trial one completion checklist with a required certificate reference. Keep final invoice approval with the office.',
 measure:'For two weeks, compare the share of completed jobs ready to invoice on the same day against the preceding fortnight.',
 next:'The office lead will review the trial results with the team after two weeks.',
 volume:'20',minutes:'12',weeks:'46',fraction:'50',basis:'Fictional practice figures. The saving assumes half the handover time can be removed.',
 scope:'Prepare a completion checklist and a daily exceptions list. Test on a small batch and train the office lead.',
 limits:'The client provides sample jobs and confirms permissions. The trial excludes replacing the accounts system.',
 timetable:'Week 1 · Map the handover and test the checklist.\nWeeks 2–3 · Run the trial and compare results.\nWeek 4 · Hand over instructions and agree support.',
 decision:'Confirm the trial scope and nominate the person responsible for sign-off.'
})
const fmt=(n)=>n.toLocaleString('en-GB',{maximumFractionDigits:2})
const gbp=(n)=>n.toLocaleString('en-GB',{style:'currency',currency:'GBP'})
function number(s,max=99999999.99){
 if(!/^\d{1,8}(?:\.\d{1,2})?$/.test(s||'')||Number(s)>max)return null
 return Number(s)
}
function model(d){
 const [v,m,w,p,r]=[number(d.volume),number(d.minutes),number(d.weeks,52),number(d.fraction,100),number(d.rate)]
 const used=!!(d.volume||d.minutes||d.weeks||d.fraction||d.rate)
 if(!used)return {}
 if(!(v>0&&m>0&&w>=1&&p!==null)||d.rate&&!(r>0))return {invalid:true}
 const hours=v*m*w/60
 const saved=hours*p/100
 return {hours,saved,value:r===null?null:saved*r}
}
export function salesKit({db,esc,notify}){
 let generation=0,root,items=[],person='',admin=false,selected=example,draft=sample(),version=0,dirty=false,saving=false,tab=0,query='',busy=false
 const rpc=async(action_name,arg={})=>{
  const {data,error}=await db.rpc('aurel_trade_work',{action_name,arg})
  if(error)throw error
  return data
 }
 const el=s=>root?.querySelector(s)
 const here=n=>generation===n&&root&&root===document.getElementById('kit-root')
 const current=()=>selected!==example
 const edited=()=>current()&&(dirty||saving)
 const checked=k=>String(draft[k]||'').trim()
 const button=(id,text,style='',disabled=false)=>`<button type="button" data-sk="${id}" class="${style}" ${disabled?'disabled':''}>${esc(text)}</button>`
 const render=()=>'<section id="kit-root" class="sk" aria-label="Sales playbook"><p role="status">Opening your playbook…</p></section>'
 const visible=r=>admin||r.owner_name===person
 const opt=r=>`<option value="${esc(r.id)}" ${String(r.id)===String(selected.id)?'selected':''}>${esc([r.legal_name,r.reg,admin&&r.owner_name].filter(Boolean).join(' · '))}</option>`
 function options(){
  const q=query.trim().toLowerCase()
  const rows=items.filter(r=>r!==selected&&[r.legal_name,r.trade,r.reg,r.town,r.owner_name].join(' ').toLowerCase().includes(q))
  return opt(example)+(current()?opt(selected):'')+rows.map(opt).join('')+(!rows.length&&q?'<option disabled>No other firms match</option>':'')
 }
 const field=k=>{
  const [title,hint,max]=fields[k]
  const atr=`data-sk-field="${k}" maxlength="${max}" placeholder="${esc(hint)}" autocomplete="off"`
  const v=esc(draft[k]||'')
  return `<label>${esc(title)}${max>200?`<textarea ${atr} rows="3">${v}</textarea>`:`<input ${atr} ${numbers.has(k)?'inputmode="decimal"':''} value="${v}">`}</label>`
 }
 const block=(label,content)=>`<article class="sk-panel"><h3>${esc(label)}</h3>${content}</article>`
 const line=(number,title,body)=>`<div class="sk-step"><b>${number}</b><div><strong>${esc(title)}</strong><p>${esc(body)}</p></div></div>`
 const section=(k,title=fields[k][0])=>checked(k)?`<section><h4>${esc(title)}</h4><p>${esc(checked(k))}</p></section>`:''
 const intake=()=>examples.find(([re])=>re.test(selected.trade||''))
 function script(){
  const r=selected,who=current()?person:'your name'
  const [,prompt,focus,metric]=intake()
  const main=r.opener==='Time'?'What’s the last thing your team brought back to you that you thought was already sorted?':r.opener==='Billing'?'Thinking about the last job you finished, what held up the invoice, if anything?':'What keeps taking you away from the work you should be doing?'
  const opener=`Hi, it’s ${who} from Aurel Group. We help businesses sort out recurring problems that take up time or hold up payment. Have you got a moment?`
  return `<div class="sk-pair"><div>
   ${block('The first conversation',line('01','Ask for the right role',`Could I speak to ${r.role||'the person who runs day-to-day operations'}?`)
   +line('02','Ask permission',opener)+line('03',r.opener||'Opening question',main)
   +line('04','If it fits their answer',r.question||prompt)
   +line('05','Check the impact','How often has that happened in the last week? What did someone have to do to put it right?')
   +line('06','Invite them to a free Business Performance Review','Would it help to spend 20–30 minutes walking through one recent example together? We’ll send you a short summary of the problem and one change worth testing. The review is free. Who should join us and when would suit you?'))}
   ${button('tab1','Open discovery notes →','sk-primary')}
   </div><div>
   ${block('Why this firm',`<p>${esc([r.trade,r.town||r.area,r.pool].filter(Boolean).join(' · '))}</p><p>${esc(r.signal||r.office||r.staff_note||r.sales_note||'Check the source evidence in Trade calls.')}</p><small>Use the evidence to choose a question. Let the prospect tell you whether it matters.</small><h4>${esc(focus)}</h4><p>${esc(prompt)}</p><small>${esc(metric)}</small>`)}
   ${block('If they push back',objections.map(([label,reply,action])=>`<details><summary>${esc(label)}</summary><p>“${esc(reply)}”</p><small>${esc(action)}</small></details>`).join(''))}
   </div></div>`
 }
 function discovery(){
  return `<div class="sk-pair"><div>${block('Free Business Performance Review',
   '<small>20–30 minutes · Start with one recent job. Ask permission to take notes.</small>'
   +line('1','Choose a workflow · 3 min','If we could fix one recurring frustration today, what would you choose?')
   +line('2','Trace a real example · 7 min','Take me from the trigger to the finish. What had to be copied, checked or chased? Who stepped in?')
   +line('3','Measure the impact · 5 min','How many times last week? How long per case? What actually gets delayed? Is the week typical?')
   +line('4','Design a small test · 5 min','What must stay under human control? What could we trial safely, and how would you know it helped?')
   +line('5','Read it back · 5 min','Have I got that right? Who owns the next action, and by when? If there’s no worthwhile change, we can stop here.'))}
   ${block('Internal only',field('notes')+'<small>These notes stay out of the review and proposal. Use Trade calls to record the outcome and schedule the next action.</small>')}
   </div><div>${block('Client-facing summary',field('trading')+reviewFields.map(field).join(''))}
    ${button('tab2','Check business case →','sk-primary')}</div></div>`
 }
 function estimate(){
  const m=model(draft)
  if(m.invalid)return '<div class="sk-warning">Check the time inputs. Use positive figures, 1–52 weeks and a saving between 0 and 100%. Enter up to two decimal places. Hourly cost is optional.</div>'
  if(!m.hours)return ''
  return `<section class="sk-case"><h4>Illustrative annual capacity</h4><strong>${fmt(m.saved)} hours freed</strong><p>${fmt(Number(draft.volume))} times a week × ${fmt(Number(draft.minutes))} minutes × ${fmt(Number(draft.weeks))} weeks ÷ 60 = ${fmt(m.hours)} hours today. Estimated reduction of ${fmt(Number(draft.fraction))}%.</p>
  ${m.value===null?'':`<p>At ${gbp(Number(draft.rate))} per hour, the time is worth ${gbp(m.value)} a year. This is a capacity estimate. Actual cash savings depend on how the time is used.</p>`}
  <p>${esc(checked('basis')||'Assumptions to confirm.')}</p></section>`
 }
 function costs(){
  const set=number(draft.setup),monthly=number(draft.monthly)
  if(set===null||monthly===null)return '<div class="sk-warning">Enter both fees in pounds using up to two decimal places. Use 0 only where there is no charge.</div>'
  return `<section class="sk-case"><h4>Proposed fees</h4><p>One-off · ${gbp(set)}<br>Monthly · ${gbp(monthly)}</p><strong>${gbp(set+12*monthly)}</strong><p>Illustration covering the one-off fee and 12 monthly payments. See terms for tax, duration and other costs.</p></section>`
 }
 function preview(){
  const proposal=tab===3
  return `<div class="sk-paper">
   <small>AUREL GROUP &nbsp; / &nbsp; ${current()?'DRAFT':'FICTIONAL PRACTICE DRAFT'}</small>
   <h2>${proposal?'Proposal':'Free Business Performance Review'}</h2>
   <p>${esc(checked('trading')||selected.legal_name)}${checked('trading')?' · '+esc(selected.legal_name):''}<br>${new Date().toLocaleDateString('en-GB',{dateStyle:'long',timeZone:'Europe/London'})}</p>
   ${section('workflow')+section('issue')+section('consequence')+section('process')+section('improvement')+section('measure')}
   ${estimate()}
   ${proposal?section('scope')+section('limits')+section('timetable')+costs()+section('terms')+section('decision'):section('next')}
   <footer>${proposal?'Draft for discussion. Work starts only after a separate agreement.':'The review is free. Any implementation would be agreed separately.'}</footer>
   </div>`
 }
 function required(){
  const keys=['workflow','issue','consequence','improvement','measure',...(tab===3?proposalFields:['next'])]
  const m=model(draft)
  const needs=keys.filter(k=>!checked(k)).map(k=>fields[k][0])
  if(tab===3)for(const k of ['setup','monthly'])if(checked(k)&&number(draft[k])===null)needs.push(fields[k][0])
  if(m.invalid)needs.push('Complete or clear the time inputs')
  if(m.hours&&!checked('basis'))needs.push(fields.basis[0])
  return needs
 }
 function output(){
  const gaps=required()
  const locked=current()&&selected.gate==='Do not contact'
  const why=locked?'This firm has objected to contact. Export is disabled.':gaps.length?'Complete before export · '+gaps.join(' · '):'Check all wording, figures and permissions before sharing. Export creates a draft only.'
  return `<div class="sk-output"><small>${esc(why)}</small><div class="sk-buttons">${button('print','Print / save PDF','sk-primary',locked||gaps.length)}${button('html','Save HTML draft','',locked||gaps.length)}</div></div>${preview()}`
 }
 function editor(){
  const proposal=tab===3
  const caseFields=`<p>Use figures supplied by the business. Leave all inputs blank to omit the estimate. Exclude unpaid invoices and revenue from this time calculation.</p><div class="sk-grid">${['volume','minutes','weeks','fraction','rate'].map(field).join('')}</div>${field('basis')}`
  return `<div class="sk-pair sk-doc"><div>${block(proposal?'Edit proposal':'Edit findings',
    (proposal?`<details><summary>Edit findings and assumptions</summary>${field('trading')+reviewFields.slice(0,-1).map(field).join('')+caseFields}</details>${proposalFields.map(field).join('')}`:
    `${field('trading')+reviewFields.map(field).join('')}<h4>Optional time estimate</h4>${caseFields}`))}
    ${button(proposal?'tab2':'tab3',proposal?'← Back to review':'Draft a proposal →','sk-primary')}
    </div><div data-sk-preview>${output()}</div></div>`
 }
 function status(){
  return current()?`<div class="sk-buttons"><small role="status">${saving?'Saving…':dirty?'Unsaved changes':version?'Saved · revision '+version:'No saved draft'}</small>${button('save','Save draft','sk-primary',saving||!dirty)}${button('reload','Reload','',saving)}</div>`:
   `<div class="sk-buttons"><small>Practice · Changes stay on this page</small>${button('reset','Reset example')}</div>`
 }
 function paint(){
  const gate=selected.gate||'Unknown'
  const message=!current()?'Practice only. Select an assigned company to work on a real draft.':gate==='Do not contact'?'Stop all outreach. This firm has objected to contact.':gate==='Clear'&&selected.owner_name===person?'Recheck the number in Trade calls immediately before dialling. Log outcomes and objections there.':'Preparation only. Do not dial. Check the assigned caller and screening status in Trade calls.'
  root.innerHTML=`<header class="sk-head"><div><small>AUREL GROUP &nbsp; / &nbsp; SALES PLAYBOOK</small><h2>${esc(selected.legal_name)}</h2><p>${esc([selected.owner_name,selected.trade,selected.reg].filter(Boolean).join(' · '))}</p></div>
   <div class="sk-picker"><label>Find a firm<input data-sk-find type="search" autocomplete="off" placeholder="Name, trade or number" value="${esc(query)}"></label><label>Choose a company<select data-sk-pick>${options()}</select></label></div></header>
   <div class="sk-note"><strong>${esc(gate)} · </strong>${esc(message)}</div>
   <div class="sk-tools"><div class="sk-buttons">${tabs.map((t,i)=>button('tab'+i,(i+1)+' · '+t,tab===i?'sk-primary':'')).join('')}</div><div data-sk-status>${status()}</div></div>
   <fieldset ${saving?'disabled':''}>${tab===0?script():tab===1?discovery():editor()}</fieldset>`
 }
 function download(){
  const html='<!doctype html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Aurel Group · Draft</title><style>body{margin:6% auto;max-width:43rem;padding:0 1rem;font:16px/1.5 system-ui;color:#173133;overflow-wrap:anywhere}h2{font:normal 2rem Georgia}h4{margin:1.2em 0 0;color:#124936}p{white-space:pre-wrap;margin:.3em 0}section{break-inside:avoid}.sk-case{background:#edf6f2;padding:.6em 1em;margin:1em 0}footer{margin-top:2em;border-top:1px solid #ccc;padding-top:.7em;font-size:.9em}</style><body>'+preview()+'</body></html>'
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}))
  link.download='aurel-'+(current()?'':'practice-')+(tab===3?'proposal':'review')+'-draft.html'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),4000)
 }
 async function choose(id,initial=false){
  if(busy||saving)return
  if(!initial&&dirty&&!window.confirm('Discard unsaved changes and load a fresh draft?')){paint();return}
  const match=id?items.find(r=>String(r.id)===String(id)):example
  if(!match){
   notify('That company is unavailable for your account.',true)
   paint()
   return
  }
  const n=++generation
  busy=true
  root.innerHTML='<p role="status">Loading draft…</p>'
  try{
   const data=match===example?{draft:sample(),version:0}:await rpc('kit_load',{id:match.id})
   if(!here(n))return
   if(!data||!Number.isInteger(data.version)||data.version<0||!data.draft||typeof data.draft!=='object'||Array.isArray(data.draft))throw Error()
   const clean={}
   for(const [k,v] of Object.entries(data.draft)){
    if(!Object.hasOwn(fields,k)||typeof v!=='string'||v.length>fields[k][2])throw Error()
    clean[k]=v
   }
   selected=match
   draft=clean
   dirty=false
   query=''
   version=data.version
   if(!initial)tab=0
  }catch{
   if(here(n))notify('Could not open that draft. Check your access and retry. The current draft is unchanged.',true)
  }finally{
   if(here(n)){busy=false;paint()}
  }
 }
 async function save(){
  if(!current()||busy||saving||!dirty)return
  if(new TextEncoder().encode(JSON.stringify(draft)).length>32000){notify('Draft too long. Shorten the notes and try again.',true);return}
  const n=generation
  saving=true
  el('[data-sk-status]').innerHTML=status()
  el('fieldset').disabled=true
  el('[data-sk-pick]').disabled=true
  try{
   const data=await rpc('kit_save',{id:selected.id,draft:{...draft},version})
   if(!here(n))return
   if(!Number.isInteger(data?.version)||data.version<=version)throw Error()
   version=data.version
   dirty=false
   notify('Draft saved. Nothing has been sent.')
  }catch{
   if(here(n))notify('Draft not saved. Check your connection and access. If another revision exists, copy your changes before reloading.',true)
  }finally{
   if(here(n)){
    saving=false
    el('[data-sk-status]').innerHTML=status()
    el('fieldset').disabled=false
    el('[data-sk-pick]').disabled=false
   }
  }
 }
 function input(e){
  const t=e.target,k=t.dataset.skField
  if(busy||saving)return
  if(t.hasAttribute('data-sk-find')){
   query=t.value
   el('[data-sk-pick]').innerHTML=options()
   return
  }
  if(!k||!Object.hasOwn(fields,k))return
  draft[k]=t.value
  dirty=true
  el('[data-sk-status]').innerHTML=status()
  if(tab>1)el('[data-sk-preview]').innerHTML=output()
 }
 function change(e){
  if(e.target.hasAttribute('data-sk-pick'))choose(e.target.value)
 }
 function click(e){
  const b=e.target.closest('[data-sk]')
  if(!b||b.disabled||saving||busy)return
  const key=b.dataset.sk
  if(/^tab[0-3]$/.test(key)){
   tab=Number(key.slice(-1))
   paint()
   el('.sk-tools')?.scrollIntoView?.({block:'nearest'})
   return
  }
  if(key==='save')return save()
  if(key==='reload'||key==='reset')return choose(selected.id)
  if(tab<2||required().length||selected.gate==='Do not contact')return
  if(key==='html')download()
  if(key==='print')window.print()
 }
 function beforeExit(e){
  if(edited()){e.preventDefault();e.returnValue=''}
 }
 function clear(){
  generation++
  window.removeEventListener('beforeunload',beforeExit)
  if(root){
   root.removeEventListener('click',click)
   root.removeEventListener('input',input)
   root.removeEventListener('change',change)
   root.replaceChildren()
  }
  root=null
  items=[]
  person=query=''
  admin=dirty=busy=saving=false
  selected=example
  draft=sample()
  version=tab=0
 }
 async function start(id){
  clear()
  root=document.getElementById('kit-root')
  if(!root)return
  const n=generation
  root.addEventListener('click',click)
  root.addEventListener('input',input)
  root.addEventListener('change',change)
  window.addEventListener('beforeunload',beforeExit)
  root.innerHTML='<p role="status">Loading assigned businesses…</p>'
  try{
   const data=await rpc('list')
   if(!here(n))return
   if(!Array.isArray(data?.items)||!data.operator)throw Error()
   person=data.operator
   admin=data.admin===true
   items=data.items.filter(visible).sort((a,b)=>String(a.legal_name).localeCompare(String(b.legal_name),'en-GB'))
  }catch{
   if(!here(n))return
   notify('The company list is unavailable. Practice is still available.',true)
   paint()
   return
  }
  await choose(id,true)
 }
 return {render,start,clear,hasChanges:edited}
}
