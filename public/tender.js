// Internal, read-only by default. The server enforces the operator's scope.
const labels = {all:'All evidence',signed:'Signed work',named_award:'Named supplier',framework:'Framework supplier',shortlist:'Named shortlist',bid:'Submitted bid',unconfirmed:'Check evidence',excluded:'Excluded notice'};
const date = d => d ? new Date(String(d).length===10 ? d+'T12:00:00Z' : d).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'Europe/London'}) : 'Pending';
const safe = url => {try{const u=new URL(url);return u.protocol==='https:' && !u.username && !u.password ? u.href : null}catch{return null}};
export async function render(root,{api,esc,me,toast,openFirm}){
 const h = t=>esc(String(t??''));
 const admin = me==='Sam';
 const scopes={all:'All firms',focus:'Original 83 to check',priority:'Priority firms with notices',listed:'On the call board',large:'Notice value £1m or more'};
 const money = r => r.notice_amount!=null && /^[A-Z]{3}$/.test(r.currency||'') ? new Intl.NumberFormat('en-GB',{style:'currency',currency:r.currency,maximumFractionDigits:0}).format(r.notice_amount) : '';
 let scope='all',tier='all',search='',offset=0,turn=0;
 root.innerHTML='<section class="panel stack"><div class="row"><span class="eyebrow">Procurement evidence</span><span class="pill">Research only</span></div><h2>Tenders and signed work</h2><p>Signed work comes first. A named bidder, shortlisted firm or framework supplier can also be worth researching. Capacity and future revenue need separate evidence.</p><p class="muted">A notice value can cover several suppliers. Recording evidence never authorises contact.</p><form class="row" data-filters><label>Group <select name="scope">'+Object.entries(scopes).map(([v,t])=>'<option value="'+v+'">'+h(t)+'</option>').join('')+'</select></label><label>Evidence <select name="tier">'+Object.entries(labels).map(([v,t])=>'<option value="'+v+'">'+h(t)+'</option>').join('')+'</select></label><label>Find a company or notice <input type="search" name="search" maxlength="100" placeholder="Company, number or title"></label><button type="submit" class="primary">Show firms</button></form><div data-counts class="row" aria-live="polite"></div></section>'+
 (admin?'<details class="panel"><summary>Record a named bid or shortlist</summary><form data-lookup class="row"><label>Companies House number <input name="reg" required maxlength="8" pattern="([A-Za-z]{2}[0-9]{6}|[0-9]{8})"></label><button type="submit">Find in Sales Pro</button></form><div class="stack" data-inspect></div></details>':'')+
 '<div class="stack" data-rows aria-live="polite"></div><div class="row" data-pages></div>';
 const qs=selector=>root.querySelector(selector);
 const list=qs('[data-rows]'),page=qs('[data-pages]'),counts=qs('[data-counts]');
 const fail=(node,e)=>{node.innerHTML='<p class="warn" role="alert">'+h(e?.message||'Could not load evidence. Please retry.')+'</p>'};
 const source = r => (safe(r.source_url)?'<a href="'+h(safe(r.source_url))+'" target="_blank" rel="noopener noreferrer">View source</a>':'Source unavailable')+' · '+(r.claim_ok?'Signed ':'Dated ')+h(date(r.event_date))+' · Checked '+h(date(r.checked_at))+(money(r)?' · Notice '+h(money(r)):'');
 const delivery = d=>{
  if(!d)return '';
  const stats=[d.staff!=null?'Reported staff '+h(d.staff):'',d.turnover!=null?'Reported turnover £'+h(Number(d.turnover).toLocaleString('en-GB'))+' '+h(d.year||''):'',d.period&&d.staff!=null?'Period to '+h(date(d.period)):''].filter(Boolean);
  const link=(u,t)=>safe(u)?'<a href="'+h(safe(u))+'" target="_blank" rel="noopener noreferrer">'+h(t)+'</a>':'';
  const proof=(d.evidence||[]).map(e=>'<p>'+h(e.proof)+' '+link(e.url,'Source')+' · checked '+h(date(e.checked_at))+'</p>').join('');
  return '<div class="ops-capacity"><strong>Delivery evidence</strong><p>'+ (stats.join(' · ')||(!proof?'Check staff, accounts or comparable projects.':''))+' '+link(d.filing,'Filing')+'</p>'+proof+'<small>Capacity for this specific contract still needs confirmation.</small></div>';
 };
 const card = r=>'<article class="panel stack"><div class="row"><span class="pill">'+h(r.label)+'</span><span class="muted">'+h(r.pool||'Research list')+' · '+h(r.owner_name||'Unassigned')+'</span></div>'+
 '<div><strong>'+h(r.legal_name)+'</strong> <span class="muted">'+h(r.reg)+'</span></div><div>'+h(r.title)+'</div><p class="muted">'+source(r)+'</p><p class="'+(r.review_needed?'warn':'muted')+'">'+h(r.note)+'</p>'+
 delivery(r.delivery)+'<div><strong>Suggested question</strong> '+h(r.question)+'</div>'+(r.other_reasons?.length?'<p class="muted">Other signals · '+h(r.other_reasons.join(', ').replaceAll('_',' '))+'</p>':'')+
 '<div class="row">'+(r.listed?'<button type="button" data-firm="'+h(r.firm)+'">Open firm</button>':'')+'<button type="button" data-trail="'+h(r.reg)+'" aria-expanded="false">Review all evidence</button></div><div class="stack" data-inspect hidden></div></article>';
 async function load(){
   const id=++turn;
   counts.textContent='Checking sources…';page.replaceChildren();list.replaceChildren();
   try{
    const r=await api({op:'list',scope,tier,search,offset});
    if(id!==turn||!list.isConnected)return;
    counts.innerHTML='<strong>'+h(r.total)+' matching</strong>'+Object.entries(labels).filter(([k])=>k!=='all'&&r.counts[k]).map(([k,t])=>'<button type="button" data-tier="'+k+'" aria-pressed="'+String(k===tier)+'">'+h(t)+' · '+h(r.counts[k])+'</button>').join('');
    list.innerHTML=r.rows.map(card).join('')||'<p class="panel empty">No firms match these filters. Try a wider group.</p>';
    if(r.total>15||offset>0)page.innerHTML='<button type="button" data-page="-15" '+(offset===0?'disabled':'')+'>Previous</button> <span>'+h(offset+1)+'–'+h(offset+r.rows.length)+' of '+h(r.total)+'</span> <button type="button" data-page="15" '+(offset+r.rows.length>=r.total?'disabled':'')+'>Next</button>';
   }catch(e){if(id===turn){counts.textContent='';fail(list,e)}}
 }
 async function inspect(node,reg){
   node.hidden=false;node.textContent='Checking the company…';node.dataset.ref=reg;
   try{
    const r=await api({op:'inspect',reg});
    if(node.dataset.ref!==reg)return;
    node.innerHTML='<strong>'+h(r.legal_name)+' · '+h(r.reg)+'</strong>'+
    (r.events.map(x=>'<div class="panel stack"><strong>'+h(x.label)+' · '+h(x.title)+'</strong><div>'+source(x)+'</div><div>'+h(x.note)+'</div>'+
     (admin&&x.submission&&x.tier!=='excluded'?'<details><summary>Withdraw this bid record</summary><form class="stack" data-update="withdraw"><input type="hidden" name="reg" value="'+h(r.reg)+'"><input type="hidden" name="source_url" value="'+h(x.source_url)+'"><label>Reason <input name="note" minlength="15" maxlength="550" required></label><label><input type="checkbox" name="confirmed" required> I have checked the correction.</label><button type="submit">Withdraw evidence</button><div role="status"></div></form></details>':'')+'</div>').join('')||'<p>No named evidence recorded yet.</p>')+
    (admin?'<details><summary>Record evidence for '+h(r.legal_name)+'</summary><form class="stack" data-update="record"><p>Use a published buyer document or an accountable company source that identifies the business and procurement. An advert, intention to bid or anonymous bidder count is insufficient.</p>'+
     '<input type="hidden" name="reg" value="'+h(r.reg)+'"><label>Evidence <select name="tier"><option value="bid">Submitted bid</option><option value="shortlist">Named shortlist</option></select></label><label>Tender title <input required name="title" minlength="3" maxlength="500"></label><label>Date of bid or shortlist <input required type="date" name="event_date"></label><label>Published source <input type="url" name="source_url" placeholder="https://" required maxlength="900"></label><label>Where is this firm named? <textarea name="note" required minlength="15" maxlength="550"></textarea></label><label><input type="checkbox" required name="confirmed"> I matched the legal entity and found explicit evidence of the selected stage.</label><button type="submit" class="primary">Save research only</button><div role="status"></div></form></details>':'');
   }catch(e){fail(node,e)}
 }
 qs('[data-filters]').onsubmit=e=>{e.preventDefault();const form=e.currentTarget;scope=form.elements.scope.value;tier=form.elements.tier.value;search=form.elements.search.value;offset=0;load()};
 counts.onclick=e=>{const b=e.target.closest('[data-tier]');if(!b)return;tier=tier===b.dataset.tier?'all':b.dataset.tier;qs('[data-filters]').elements.tier.value=tier;offset=0;load()};
 page.onclick=e=>{const b=e.target.closest('[data-page]');if(!b)return;offset=Math.max(0,offset+Number(b.dataset.page));load();counts.scrollIntoView({block:'nearest'})};
 list.onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.firm){openFirm(b.dataset.firm);return}if(!b.dataset.trail)return;const area=b.closest('article').querySelector('[data-inspect]');if(!area.hidden){area.hidden=true;b.setAttribute('aria-expanded','false');return}b.setAttribute('aria-expanded','true');inspect(area,b.dataset.trail)};
 if(admin){
  const lookup=qs('[data-lookup]');
  lookup.onsubmit=e=>{e.preventDefault();inspect(lookup.nextElementSibling,lookup.elements.reg.value.toUpperCase())};
  const submit=async e=>{const form=e.target;if(!form.matches('[data-update]'))return;e.preventDefault();const b=form.querySelector('button[type=submit]'),s=form.querySelector('[role=status]');b.disabled=true;s.textContent='Saving research…';
   const values=Object.fromEntries(new FormData(form));try{await api({...values,op:form.dataset.update,confirmed:!!form.elements.confirmed.checked});toast('Evidence updated. Contact permissions are unchanged.');if(lookup.parentElement.contains(form))await inspect(lookup.nextElementSibling,values.reg);await load()}catch(err){b.disabled=false;s.textContent=err?.message||'Could not save. Check the evidence.'}
  };
  lookup.parentElement.onsubmit=submit;list.onsubmit=submit;
 }
 await load();
}
