// The database rechecks access and objections on every request.
// Only a fresh preflight can return a phone to an assigned caller.
export function parseScreen(text,order){
 const rows=[],seen=new Set();
 for(const raw of text.replace(/^\uFEFF/,'').split(/\r?\n/)){
  if(!raw.trim())continue;
  const a=raw.split(/[\t,;]/).map(s=>s.trim().replace(/^"([^"]*)"$/,'$1').trim().toLowerCase());
  if(!rows.length&&/^(phone|telephone|number|phone number|telephone number)$/.test(a[0])){
   if(a.length!==3||a.slice(1).join(',')!==order)throw Error('Match the column order to the header first.');
   continue;
  }
  let number=a[0].replace(/[ ()-]/g,'').replace(/^\+44/,'0');
  if(/^[1238]\d{9}$/.test(number))number='0'+number;
  if(!/^0[1238]\d{9}$/.test(number)||seen.has(number)||a.length!==3||a.slice(1).some(x=>!['yes','no'].includes(x)))
   throw Error('Check row '+(rows.length+1)+'. Supply a unique number and two Yes or No results. Nothing imported.');
  const [t,c]=order==='tps,ctps'?[a[1],a[2]]:[a[2],a[1]];
  rows.push({phone:number,tps:t==='yes',ctps:c==='yes'});seen.add(number);
 }
 if(!rows.length||rows.length>2000)throw Error('Check the number of results.');
 return rows;
}
export function tradeDesk({db,esc,safeUrl,money,date,notify,open,close,modalBody}){
 let generation=0,items=[],admin=false,me='',page=0,filter={q:'',owner:'',trade:'',size:'',batch:'',gate:'',sort:'Ranked'},totalPages=1;
 const cap=24;
 const count=fn=>items.filter(fn).length;
 const call=async(action_name,arg={})=>{const {error,data}=await db.rpc('aurel_trade_work',{action_name,arg});if(error)throw error;return data};
 function clear(){generation++;document.getElementById('modal-title').textContent='';items=[];me='';admin=false;page=0;filter={q:'',owner:'',trade:'',size:'',batch:'',gate:'',sort:'Ranked'};modalBody.replaceChildren();close()}
 async function refresh(){
  const original=generation;const data=await call('list');if(original!==generation)throw Error('Session changed');
  if(!Array.isArray(data?.items))throw Error('The trade list is unavailable.');
  admin=data.admin===true;me=data.operator;items=data.items;return {admin,me};
 }
 function options(values,current){return values.map(x=>'<option '+(current===x?'selected':'')+' value="'+esc(x)+'">'+esc(x)+'</option>').join('')}
 const choice=(label,key,vals)=>'<label>'+label+'<select data-filter="'+key+'">'+(key==='sort'?'':'<option value="">All</option>')+options(vals,filter[key])+'</select></label>';
 const distinct=k=>[...new Set(items.map(x=>x[k]).filter(Boolean))].sort();
 const time=d=>d?new Date(d).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/London'}):'';
 const act=(name,label,id='',cls='')=>'<button type="button" class="btn '+cls+'" data-action="tr-'+name+'" data-id="'+esc(id)+'">'+esc(label)+'</button>';
 const link=(name,url)=>url&&safeUrl(url)!=='#'?'<a target="_blank" rel="noreferrer noopener" href="'+esc(safeUrl(url))+'">'+esc(name)+' ↗</a>':'';
 const staff=r=>r.staff!=null?r.staff+' reported':r.lower!=null?r.lower+'+ indicated':'Unknown';
 const sales=r=>r.sales!=null?money(r.sales):'Undisclosed';
 const flag=r=>'<span class="tp-flag '+(r.gate==='Clear'?'ok':r.gate==='Do not contact'||r.gate==='Register match'?'bad':'')+'">'+esc(r.gate)+'</span>';
 const metric=(a,b)=>'<div><strong>'+esc(a)+'</strong><span>'+esc(b)+'</span></div>';
 const actionable=r=>r.qualified&&r.pool!=='Reserve'&&!['Research hold','Identity changed','Do not contact','Closed','Register match'].includes(r.gate);
 const due=r=>!!r.mail_task||!!(r.next_at&&Date.parse(r.next_at)<=Date.now());
 const mailTasks=()=>items.filter(r=>r.mail_task).map(r=>({id:r.id,owner:r.owner_name,name:r.legal_name,task:r.mail_task,due:r.mail_due,gate:r.gate}));
 function selected(){
  const q=filter.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const a=items.filter(r=>(!filter.owner||r.owner_name===filter.owner)&&(!filter.trade||r.trade===filter.trade)&&
   (!filter.size||({'5+ reported':r.staff>=5,'10+ reported':r.staff>=10,'0–1 reported':r.staff!=null&&r.staff<=1,'2–4 reported':r.staff>=2&&r.staff<=4,'Team evidence':r.lower>=5,'Office evidence':!!r.office,'£1m+ reported':r.sales>=1000000,'Unknown headcount':r.staff==null}[filter.size]??(r.band===filter.size)))&&
   (!filter.gate||r.gate===filter.gate)&&(!filter.batch||({'Callbacks':r.outcome==='Callback','Due now':due(r),'Qualified':actionable(r),'Mail follow-ups':!!r.mail_task,'Reviews booked':r.outcome==='Review booked','Reviews held':r.review_held,'Proposals':r.proposed,'Paid':r.paid>0,'Unworked':!r.outcome}[filter.batch]??(r.pool===filter.batch)))&&
   q.every(part=>[r.legal_name,r.reg,r.area,r.town,r.host,r.signal,r.question,r.notes,r.sic].join(' ').toLowerCase().includes(part)));
  if(filter.sort==='Staff')a.sort((a,b)=>(b.staff??-1)-(a.staff??-1));
  if(filter.sort==='Turnover')a.sort((a,b)=>(b.sales??-1)-(a.sales??-1));
  if(filter.sort==='Next action')a.sort((a,b)=>(a.mail_due||a.next_at||'z').localeCompare(b.mail_due||b.next_at||'z'));
  return a;
 }
 function list(){
  const a=selected();totalPages=Math.max(1,Math.ceil(a.length/cap));page=Math.min(page,totalPages-1);
  return '<div class="tp-row"><b>'+a.length+' firms · Page '+(page+1)+' of '+totalPages+'</b><div>'+ (page?act('back','← Previous'):'')+(page+1<totalPages?act('next','Next →'):'')+'</div></div>'+
  (a.length?'<div class="tp-cards">'+a.slice(page*cap,page*cap+cap).map(r=>`<article><div class="tp-row"><small>#${r.priority} · ${esc(r.pool)} · ${esc(r.owner_name)}</small>${flag(r)}</div>
    <h3>${esc(r.legal_name)}</h3><small>${esc(r.trade)} · ${esc(r.town||r.area)} (registered)</small>
    <div class="tp-kpi">${metric(staff(r),'Staff')}${metric(sales(r),'Turnover')}${metric(r.office?'Evidence':'Unknown','Office')}</div>
    ${r.mail_task?'<p><strong>'+esc(r.mail_task==='Call'?'Email follow-up due':'Reply received')+'</strong> · '+esc(time(r.mail_due))+'</p>':''}
    <strong>${esc(r.band)}</strong><p>${esc(r.signal)}</p>
    <footer><small>${esc(r.outcome||r.opener)} ${r.next_at?' · '+time(r.next_at):''}</small>${act('detail','Review →',r.id)}</footer></article>`).join('')+'</div>':'<p class="panel">No firms match. Try clearing the filters.</p>');
 }
 function render(){
  return `<div class="tp"><div class="tp-intro"><div><small>AUREL GROUP &nbsp; / &nbsp; JANUARY 2027</small><h2>Trade calls</h2><p>Find one problem worth solving. Start with a free Business Performance Review.</p></div>
  <div class="tp-row">${admin?act('screen','Screening desk'):''}${act('refresh','Refresh')}</div></div>
  <div class="tp-head">${metric(items.length,admin?'Firms in research':'My firms')}${metric(count(r=>r.staff>=5),'5+ reported staff')}${metric(count(r=>!!r.office),'Office evidence')}${metric(count(r=>['Clear','Launch hold'].includes(r.gate)),'Screened · check hold')}${metric(count(r=>r.gate==='Clear'),'Clear to call')}${metric(count(r=>!!r.review_held),'Reviews held')}${admin?metric(count(r=>!!r.proposed),'Proposals')+metric(money(items.reduce((s,r)=>s+Number(r.paid),0)),'Cash received'):''}</div>
  <div class="tp-row tp-links">${act('mine','My firms')}${act('pilot','Pilot')}${act('qualified','Qualified · '+count(actionable))}${act('due','Due now · '+count(due))}${act('callbacks','Callbacks · '+count(r=>r.outcome==='Callback'))}${act('ready','Clear to call')}${act('all','Clear filters')}</div>
  <p class="hint">Qualified means at least one reason to call in Pilot or January. Unscreened means the phone checks are still due. Research hold means more evidence is needed.</p>
  <details class="tp-guide"><summary>How to use this list and understand size evidence</summary><p>Start on 4 January, or 5 January for Scottish operations. Open only a cleared firm you own and check its number immediately before each call. Display the Aurel callback number. Record objections straight away.</p>
  <p>Headcounts and annual turnover come from the cited period and may exclude subcontractors. A plus sign marks an indicative minimum from the company’s own material. Office evidence may indicate administration, published office hours or business premises. Read the source before assuming a staffed office. A registered address alone does not qualify. No missing value is treated as zero.</p>
  <p>Priority favours evidence of five or more people or £1m annual sales, then operational scale and the strength of the workflow evidence. Initial test groups are balanced by trade, opener and caller. A reserve must first be assigned to an active pool and pass all checks.</p></details>
  <div class="tp-filters"><label>Search<input data-filter="q" value="${esc(filter.q)}" placeholder="Name, town, activity"></label>${choice('Trade','trade',distinct('trade'))}${choice('Scale','size',['5+ reported','10+ reported','2–4 reported','0–1 reported','Team evidence','Office evidence','£1m+ reported','Unknown headcount',...distinct('band')])}
   ${choice('Pool or stage','batch',['Pilot','January','Reserve','Qualified','Mail follow-ups','Unworked','Callbacks','Due now','Reviews booked','Reviews held','Proposals','Paid'])}
   ${admin?choice('Caller','owner',['Sam','Neil']):''}${choice('Phone status','gate',distinct('gate'))}${choice('Sort','sort',['Ranked','Staff','Turnover','Next action'])}</div>
  <div id="tp-list">${list()}</div></div>`;
 }
 function update(){const el=document.getElementById('tp-list');if(el)el.innerHTML=list()}
 function repaint(){const el=document.getElementById('content');if(el&&el.querySelector('.tp'))el.innerHTML=render()}
 function onFilter(e){const k=e.target.dataset.filter;if(!k||!Object.hasOwn(filter,k))return;filter[k]=e.target.value;page=0;update()}
 function detail(r){
  const available=r.gate==='Clear'&&me===r.owner_name;
  const op=r.opener==='Time'?'What’s the last thing your team brought back to you that you thought was already sorted?':r.opener==='Billing'?'Thinking about the last job you finished, what held up the invoice, if anything?':'What keeps taking you away from the work you should be doing?';
  open(r.legal_name,`<div class="tp tp-detail"><div class="tp-row">${flag(r)}<b>${esc(r.owner_name)} · ${esc(r.pool)} · ${esc(r.trade)}</b></div>
   <p>${esc(r.reg)} · Registered near ${esc(r.town||r.area)} · SIC ${esc(r.sic)} · Incorporated ${esc(r.since)}</p>
   <div class="tp-refs">${link('Website',r.website)} ${link('Register',r.ch_url)} ${link('Workflow',r.source)} ${link('Business line source',r.phoneurl)+' '+link('Company ID',r.proof)}</div>
   <p><b>${esc(r.band)}</b> · ${esc(r.review_reason||'Business identity checked')} · ${esc(r.checked_on)} ${link('Latest review',r.review_url)}</p>
   <div class="tp-kpi">${metric(staff(r),'Staff')}${metric(sales(r),'Turnover')}${metric(r.office?'Evidence':'Unknown','Office')}</div>
   <p>${esc(r.staff_note||'No employee figure located.')} ${link('Headcount source',r.staff_url)}</p>
   ${r.team_note?'<p>'+esc(r.team_note)+' '+link('Team evidence',r.team_url)+'</p>':''}
   ${r.office?'<p>'+esc(r.office)+' '+link('Office evidence',r.office_url)+'</p>':''}
   <p>${esc(r.sales_note||'No reliable annual sales figure located.')} ${link('Accounts',r.sales_url)}</p>
   <p class="tp-box">${r.tender_check?`<b>${esc(r.tender_check.tier.replaceAll("_"," "))} · ${r.tender_check.claim_ok?"Signed work":"Do not imply a win"}</b><br>`:""}${esc(r.signal)}</p>
   <button class="btn" type="button" data-profile-firm="${esc(r.id)}">Commercial profile</button>
   <button class="btn" type="button" data-talk-firm="${esc(r.id)}">Conversations &amp; follow-ups</button>
   <button class="btn" type="button" data-open-kit="${esc(r.id)}">Open playbook, review &amp; proposal</button>
   <p><b>Ask for ${esc(r.role.toLowerCase())}</b></p>
   <p>“Hi, it’s ${esc(me)} from Aurel Group. We help businesses sort out recurring problems that take up time or hold up payment. Have you got a moment?”</p>
   <p><b>${esc(r.opener)}</b> · ${esc(op)}</p><p><b>Follow-up</b> · ${esc(r.question)}</p>
   <p>Let them redirect you. Ask how often it happens and what it costs. Offer a free 20–30 minute review of one problem if useful.</p>
   <p>${r.register_date?'TPS '+(r.tps?'match':'clear')+' · CTPS '+(r.ctps?'match':'clear')+' · '+esc(r.provider)+' · Register '+esc(r.register_date)+' · Checked '+time(r.checked)+' '+esc(r.evidence||''):'No screening results recorded.'}</p>
   <div class="tp-row"><div id="tp-phone">${available?act('reveal','Check and show number',r.id,'primary'):'Number withheld'}</div>${r.gate==='Do not contact'?'':act('stop','Record objection',r.id,'danger')}</div>
   <hr><p><b>${esc(r.outcome||'Unworked')}</b> ${time(r.next_at)} · ${esc(r.notes||'')}</p>
   ${r.gate==='Do not contact'?'':`<form data-form="tr-outcome" data-id="${r.id}" data-change="${esc(r.changed)}">
    <label>Outcome<select name="result">${options(['Note','No fit','Wrong number','Closed',...(available?['No answer','Spoke','Callback','Review booked']:[]),...(available||(admin&&r.touched_at)?['Review held']:[]),...(admin&&(available||r.touched_at)?['Proposal']:[])],'Note')}</select></label>
    <div class="inline-grid">
     <label>Contact method<select name="contact_method"><option value="auto">Use outcome</option>${available?'<option value="phone">Phone</option>':''}<option value="email">Email</option><option value="other">Other / admin</option></select></label>
     <label>Conversation held<select name="conversation">${options(['Unknown','Yes','No'],'Unknown')}</select></label>
     <label>Reached decision maker<select name="decision_maker">${options(['Unknown','Yes','No'],'Unknown')}</select></label>
     <label>Main problem<select name="pain">${options(['Unknown','Enquiries','Quoting','Scheduling','Job paperwork','Invoicing','Reporting','Other','None'],'Unknown')}</select></label>
    </div>
    <p class="hint">No answer and Spoke count as calls. Callback and Review booked default to phone. Select Phone for No fit, Wrong number or Closed if you dialled. Notes and later sales stages don’t add a dial.</p>
    <label>What happened and next step<textarea name="note" rows="3" maxlength="1600" placeholder="Record the issue in their words. Avoid unnecessary personal data."></textarea></label>
    <label>Callback or review time · device local time<input name="next" type="datetime-local"></label>
    ${admin?'<label>Proposal value (£) · record payments in Finance<input name="value" type="number" min="0.01" step="0.01" placeholder="Project fee"></label>':''}
    <button class="btn primary" type="submit">Save outcome</button></form>`}
   ${admin&&r.gate!=='Do not contact'?`<details><summary>Review trading evidence</summary>
    <form data-form="tr-review" data-id="${r.id}" data-change="${esc(r.changed)}">
    <label>Decision<select name="status" required><option value="">Choose a decision</option><option value="hold">Hold for research</option><option value="verified">Confirm active trading and phone source</option></select></label>
    <label>Current business or filing evidence<input type="url" name="url" maxlength="600" required placeholder="https://"></label>
    <label>Reason and evidence<textarea name="reason" minlength="12" maxlength="460" required></textarea></label>
    <button type="submit" class="btn">Save research decision</button></form></details>
    <details><summary>Manage allocation</summary><form data-form="tr-assign" data-id="${r.id}" data-change="${esc(r.changed)}">
    <label>Caller<select name="owner">${options(['Sam','Neil'],r.owner_name)}</select></label><label>Pool<select name="pool">${options(['Pilot','January','Reserve'],r.pool)}</select></label>
    <label>Opener<select name="opener">${options(['Time','Billing','Open'],r.opener)}</select></label>
    <button type="submit" class="btn">Save allocation</button></form></details>`:''}
    ${act('history','Activity history',r.id)}<div id="tp-log"></div></div>`);
 }
 function screen(){
  open('Screening desk',`<div class="tp tp-detail"><p>Choose a batch for TPS and CTPS screening. Pilot + January includes the pilot and all qualifying January firms. The full list also includes reserves. Research holds are excluded. Rechecks appear one week before expiry. Sales Pro sends nothing to the supplier.</p>
   ${act('export','Pilot only','pilot')} ${act('export','Pilot + January','active','primary')} ${act('export','Include reserves','all')} <p>${link('121prodata pricing','https://www.121prodata.co.uk/pricing')} · ${link('Results guide','https://www.121prodata.co.uk/getting-started')}</p>
   <p>Choose the returned three-column file. Check the column order against the supplier report. Yes means the number is registered. Unknown, conflicting or missing flags block the entire import.</p>
   <form data-form="tr-screen"><label>Results file<input type="file" name="file" accept=".csv,.txt,.tsv" required></label>
   <label>Column order<select name="order" required><option value="">Confirm from the report</option><option value="tps,ctps">Phone, TPS, CTPS</option><option value="ctps,tps">Phone, CTPS, TPS</option></select></label>
   <label>Source register date<input type="date" name="date" required></label>
   <label>Report reference<input name="evidence" minlength="3" maxlength="180" placeholder="Supplier reference or report filename" required></label>
   <button class="btn primary" type="submit">Check results</button></form>
   <p>The server checks dates, objections and assignment. Screening results expire after 28 days. Recheck earlier if the supplier’s data requires it. An objection always overrides a clear result.</p></div>`);
 }
 async function action(name,id){
  const r=items.find(x=>x.id===id);
  if(name==='detail'&&r)return detail(r);
  if(name==='screen'&&admin)return screen();
  if(name==='history'&&r){
   const target=document.getElementById('tp-log'),data=await call('history',{id});
   target.innerHTML=data.map(e=>'<p><b>'+esc(e.actor)+' · '+esc(e.action)+'</b> '+time(e.at_time)+'<br>'+esc([e.detail?.owner,e.detail?.pool,e.detail?.contact_method,e.detail?.pain&&e.detail.pain!=='Unknown'?e.detail.pain:'',e.detail?.note,time(e.detail?.next),e.detail?.amount?money(e.detail.amount):''].filter(Boolean).join(' · '))+'</p>').join('')||'<p>No activity yet.</p>';return;
  }
  if(name==='stop'&&r){
   if(!confirm('Block this business for both partners immediately?'))return;
   await call('objection',{id});close();await refresh();repaint();notify('Objection recorded for both callers.');return;
  }
  if(name==='reveal'&&r){
   const target=document.getElementById('tp-phone');
   target.textContent='Checking live status…';
   try{const v=await call('number',{id,changed:r.changed});
    if(!/^0[1238]\d{9}$/.test(v.number))throw Error('No valid number.');
    target.textContent=v.number;setTimeout(()=>{target.textContent='Reopen the record for a fresh check.'},45000)
   }catch(err){target.textContent='Number held';throw err}
   return;
  }
  if(name==='export'&&admin){
   const lines=await call('numbers',{scope:id||'all'});
   if(!lines.length)throw Error('There are no numbers due for screening.');
   if(lines.some(n=>!/^0[1238]\d{9}$/.test(n))||new Set(lines).size!==lines.length)throw Error('Check number formats and duplicates.');
   const url=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/plain'})),a=document.createElement('a');
   a.download='Aurel_screen_only_'+(id||'all')+'_'+lines.length+'.txt';a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);return;
  }
  if(name==='refresh'){await refresh();repaint();return}
  if(name==='next'||name==='back'){page=Math.max(0,Math.min(totalPages-1,page+(name==='next'?1:-1)));update();document.getElementById('tp-list').scrollIntoView({block:'start'});return}
  for(const k in filter)filter[k]=k==='sort'?'Ranked':'';
  if(name==='mine')filter.owner=me;
  if(name==='pilot')filter.batch='Pilot';
  if(name==='qualified')filter.batch='Qualified';
  if(name==='ready'){filter.gate='Clear';filter.owner=me}
  if(name==='due'||name==='callbacks'){filter.batch=name==='due'?'Due now':'Callbacks';filter.sort='Next action'}
  page=0;repaint();
 }
 async function submit(form,v){
  const kind=form.dataset.form;
  if(kind==='tr-screen'){
   if(!admin||!v.file||v.file.size>1048576)throw Error('Select a valid small results file.');
   const rows=parseScreen(await v.file.text(),v.order),hits=rows.filter(x=>x.tps||x.ctps).length;
   if(!confirm('Store '+rows.length+' results dated '+v.date+'? '+hits+' have register matches. Confirm the date and column order against the report.'))return;
   await call('screen',{date:v.date,evidence:v.evidence,rows,confirmed:true});
  }else{
   const key={id:form.dataset.id,changed:form.dataset.change};
   if(kind==='tr-review')await call('review',{...key,reason:v.reason,url:v.url,ok:v.status==='verified'});
   else if(kind==='tr-assign')await call('assign',{...key,owner:v.owner,pool:v.pool,opener:v.opener});
   else if(kind==='tr-outcome')await call('record',{...key,result:v.result,contact_method:v.contact_method,conversation:v.conversation,decision_maker:v.decision_maker,pain:v.pain,note:v.note,next:v.next?new Date(v.next).toISOString():null,value:v.value||null});
   else throw Error('Unknown form');
  }
  close();await refresh();repaint();notify('Saved to Sales Pro');
 }
 return {refresh,clear,render,action,onFilter,submit,mailTasks};
}
