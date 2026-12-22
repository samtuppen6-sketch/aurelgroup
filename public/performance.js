// Sam's internal review. These inputs never alter any outreach permissions.
export async function performance(root,{api,esc,panel,toast,cash,setDirty}){
 const sum=(a,k)=>a.reduce((s,r)=>s+Number(r[k]||0),0);
 const field=(t,n,type='number',args='min="0" required')=>`<label>${t}<input type="${type}" name="${n}" ${args}></label>`;
 const note=field('Supporting note','note','text','maxlength="500"');
 const columns=(names,rows)=>`<div class="ops-table"><table><thead><tr>${names.map(x=>`<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(v=>`<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
 function search(p){
  const start=new Date(p.end_day);start.setUTCDate(start.getUTCDate()-27);
  return `<div><strong>${start.toISOString().slice(0,10)} to ${esc(p.end_day)}</strong><p>${esc(p.clicks)} clicks · ${esc(p.impressions)} impressions · ${p.impressions?(100*p.clicks/p.impressions).toFixed(1)+'% CTR':'No impressions'} · Average position ${esc(p.avg_pos)}</p>
   <p class="muted">${esc(p.notes)}</p>
   ${p.pages?.length?`<details><summary>Top pages and selected queries</summary>${columns(['Page','Clicks','Impressions'],p.pages)}${columns(['Query','Clicks','Impressions'],p.queries)}<p class="muted">Selected data only. A search query cannot be assigned to a specific visitor.</p></details>`:''}</div>`;
 }
 async function show(){
 const d=await api({op:'list'}),costs=d.costs, research=costs.filter(x=>x.category==='Research'),routes=sum(research,'routes');
 root.innerHTML=`<div class="row ops-between"><span class="eyebrow">Weekly review · Director</span><button data-nav="performance">Refresh</button></div>
 ${panel('Search performance','Dated Google Search Console snapshots. Add the next complete 28 days manually. Website enquiry receipts sync separately.',d.periods.map(search).join('')+
 `<a href="https://search.google.com/search-console/performance/search-analytics?resource_id=https%3A%2F%2Faurelgroup.ai%2F" target="_blank" rel="noopener noreferrer">Open Search Console</a>
 <details><summary>Add a 28-day snapshot</summary><form class="stack" data-log="save_search"><div class="grid">${field('Last complete day','end_day','date','required max="'+d.date+'"')}${field('Clicks','clicks')}${field('Impressions','impressions')}${field('Average position','avg_pos','number','min="0.01" step="0.01" required')}</div>${note}<button class="primary">Record figures</button></form></details>`)}
 ${panel('Trade outcomes by group','Distinct firms on the call board. Counts are cumulative. A reply still needs human review.',columns(['Group','Firms','Emailed','Replies','Reviews held','Proposals','Paid'],d.groups.map(g=>[g.cohort,g.firms,g.mailed,g.replies,g.reviews,g.proposals,g.customers])))}
 ${panel('Cost and time · 13 weeks','Enter one weekly total per owner and category. Shared costs should only be recorded once.',
 `<div>${costs.length?(sum(costs,'mins')/60).toFixed(1)+' hours · '+cash(sum(costs,'spend'))+' recorded spend · '+(routes?cash(sum(research,'spend')/routes)+' research spend per validated route · '+(sum(research,'mins')/routes).toFixed(1)+' min per route':'No new routes logged'):'No time or expenses recorded.'}</div>
 <details><summary>Record or replace a weekly total</summary><form data-log="save_cost" class="stack"><div class="grid">${field('Week beginning Monday','week_start','date','required max="'+d.date+'"')}<label>Owner<select name="owner"><option>Sam</option><option>Neil</option></select></label><label>Category<select name="category">${['CRM upkeep','Research','Screening','Website','Sales admin','Delivery'].map(t=>'<option>'+t+'</option>').join('')}</select></label>
 ${field('Minutes','mins','number','min="0" max="10080" required')}${field('Cost (£)','spend','number','min="0" step="0.01" required')}${field('New validated routes, research only','routes','number','min="0" value="0" required')}</div>${note}<button class="primary">Save weekly total</button></form></details>
 ${costs.length?columns(['Week','Owner','Category','Minutes','Spend','Routes'],costs.map(x=>[x.week_start,x.owner,x.category,x.mins,cash(x.spend),x.routes])):''}`)}
 ${panel('Operational checklist','Recording progress never releases a call or message. Keep evidence free of credentials and customer details.',
 d.checks.map((r,i)=>`<details><summary>${r.done?'Complete':'Open'} · ${esc(r.area)} · ${esc(r.owner)}<br>${esc(r.label)}</summary>
 <form class="stack" data-log="check" data-index="${i}"><label>Evidence or reason<textarea name="note" required maxlength="400" minlength="4">${esc(r.proof)}</textarea></label><label>Status<select name="done"><option value="false">Open</option><option value="true" ${r.done?'selected':''}>Complete</option></select></label><button>Save status</button></form></details>`).join(''))}`;
 for(const form of root.querySelectorAll('form[data-log]'))form.onsubmit=async e=>{
  e.preventDefault();const b=form.querySelector('button');if(b.disabled)return;
  const v=Object.fromEntries(new FormData(form));const check=d.checks[form.dataset.index],op=form.dataset.log;
  if(op==='save_cost'&&costs.some(c=>c.week_start===v.week_start&&c.owner===v.owner&&c.category===v.category)&&!confirm('Replace the previous total for this week, person and category?'))return;
  b.disabled=true;
  try{await api({...v,op,code:check?.code,updated:check?.updated});setDirty(false);toast('Saved to the weekly review');await show()}catch(error){b.disabled=false;toast(error.message,true)}
 };
 }
 await show();
}
