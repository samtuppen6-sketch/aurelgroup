// Mask the comparison label through both review passes. No calls or mail actions.
export function trial({root,request,esc,safeUrl,notify}){
 let live=true,changed=false,busy=false;
 const link=(name,value)=>{
  const url=safeUrl(value);
  return url && url!=='#' ? '<a class="btn" rel="noopener noreferrer" target="_blank" href="'+esc(url)+'">'+esc(name)+' ↗</a>' : '';
 };
 const views=(results)=>!results?.length?'':`
 <h3>Completed review</h3>
 <div class="table-wrap"><table>
 <thead><tr><th>Group</th><th>Evidence</th><th>Firms</th><th>Accepted after audit</th><th>Facts correct</th><th>Wrong firms accepted</th><th>Control failures</th><th>Unresolved</th><th>Review minutes</th></tr></thead>
 <tbody>${results.map(g=>`<tr>${[g.sample,g.arm,g.firms,g.accepted,g.correct+' / '+g.checked+' ('+g.accuracy+'%)',g.wrong_acceptances,g.failures,g.unresolved,Math.round(g.review_seconds/6)/10].map(x=>'<td>'+esc(x)+'</td>').join('')}</tr>`).join('')}</tbody></table></div>
 <p>Use the totals for comparison. The two groups below them explain the mix. Both methods cover the same businesses. Never add the two accepted counts together.</p>`;
 async function refresh(values={}){
  if(!live||busy)return;
  busy=true;
  const saving=Boolean(values.step);
  try{
   const {stats:s,card:c,results}=await request({cmd:'trial',...values});
   if(!live)return;
   changed=false;
   const audit=c?.step==='audit';
   const options=audit?['Correct decision','Incorrect decision','Wrong company','Control failure','Unresolved']:['Accept','Reject','Unresolved'];
   root.innerHTML=`<section class="panel">
   <div class="overline">Quality review · internal only</div>
   <h3>${esc(s.firms)} eligible firms of ${esc(s.frozen)} frozen</h3>
   <p>${esc(s.scored)} of ${esc(s.cards)} reviews · ${esc(s.audited)} second checks</p>
   <progress aria-label="Reviews and second checks completed" value="${Number(s.scored)+Number(s.audited)}" max="${Math.max(1,s.cards*2)}"></progress>
   <p>Each business appears twice in random order. Method labels stay hidden until both passes finish. Check each card on its own evidence. Data quality decisions never change outreach.</p>
   ${!c&&!results?.length?'<p>No eligible comparison is available yet.</p>':views(results)}
   ${c?`<hr><div class="overline">${audit?'Second check':'Evidence review'} · ${esc(c.gate)}</div>
   <h3>${esc(c.name)}</h3><p>${esc(c.reg)} · ${esc(c.employees)} employees · ${esc(c.reasons.join(', ').replaceAll('_',' '))}</p>
   ${c.stage?'<p>'+esc(c.stage)+' · '+esc(c.date||'Date unknown')+'</p>':''}
   <p><strong>${esc(c.role||'Role unresolved')}</strong></p>
   <p>${esc(c.evidence)}</p>
   <div class="actions">${[['Evidence',c.source],['Supporting source',c.support],['Company',c.website],['Registry',c.registry],['Supplier record',c.notice],['Business route',c.route]].filter(([,v],i,a)=>v&&a.findIndex(([,u])=>u===v)===i).map(([n,v])=>link(n,v)).join(' ')}</div>
   ${audit?`<p>Original decision · <strong>${esc(c.verdict)}</strong> · ${esc(c.reason)}</p><p>Recheck the sources, including any rejected evidence. Count only the individual facts checked. Record concerns first, including any incorrect firm or failed safeguard.</p>`:'<p>A registered director may have no buying authority. Check the exact entity, a commercial reason, a relevant buyer role, a published business route and current restrictions.</p>'}
   <form class="stack">
   <label class="field">Decision<select name="choice" required><option value="">Select a decision</option>${options.map(o=>'<option>'+o+'</option>').join('')}</select></label>
   ${audit?`<label class="field">Facts checked<input type="number" name="checked" min="1" max="100" required></label>
   <label class="field">Correct facts<input type="number" name="correct" min="0" max="100" required></label>`:`<label><input name="confirmed" type="checkbox"> For acceptance, I confirmed all five checks above.</label>`}
   <label class="field">Reason<textarea name="why" rows="3" minlength="10" maxlength="500" placeholder="Enter a short evidence note without contact details" required></textarea></label>
   <label class="field">Active review time in seconds<input name="seconds" type="number" min="1" max="14400" required></label>
   <div><button type="submit" class="btn primary">Save ${audit?'second check':'decision'} and continue</button></div>
   </form>`:''}
   <p class="small muted">Offline comparison only. Original research costs and time are unknown. Efficiency remains unproven. A controlled repeat would need twice as many newly accepted firms per total hour, no higher cost per accepted firm, at least 95% correct facts, no wrong-company acceptances and zero control failures. Repeat if the baseline is zero or the sample is small.</p>
   </section>`;
   if(!c)return;
   const form=root.querySelector('form');
   form.oninput=()=>{changed=true};
   form.onsubmit=async e=>{
    e.preventDefault();
    if(!live||busy)return;
    const input=Object.fromEntries(new FormData(form));
    input.confirmed=Boolean(input.confirmed);
    if(input.choice==='Accept'&&!input.confirmed)return notify('Confirm the checks before accepting.',true);
    if(audit&&Number(input.correct)>Number(input.checked))return notify('Correct facts cannot exceed facts checked.',true);
    if(input.why.trim().length<10)return notify('Add a specific review reason.',true);
    if(!confirm('Save this decision to the comparison? It cannot be edited.'))return;
    const controls=[...form.elements];
    controls.forEach(x=>x.disabled=true);
    try{await refresh({...input,step:c.step,ticket:c.ticket})}
    finally{controls.forEach(x=>x.disabled=false)}
   };
  }catch{
   if(live){
    if(!saving)root.textContent='The comparison could not be loaded. Reopen this view to try again.';
    notify(saving?'Could not confirm the decision. Check eligibility and reload before retrying.':'Could not open the comparison.',true);
   }
  }finally{busy=false}
 }
 refresh();
 return {dirty:()=>live&&changed,stop(){live=false;root.replaceChildren()}};
}
