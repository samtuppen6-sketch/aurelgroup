// This workspace has no call, recording, billing or provisioning API. It never opens a microphone.
import {normaliseMeetText} from './meet.js?v=con1';
import {analyse,draft} from './voice.js?v=con1';
import {compose} from './brief.js?v=con1';

// Snapshot checked 23 December 2026. UK standard local destinations, pay as you go.
// A maximum of 5,000 monthly calls of each kind keeps microdollar arithmetic exact.
const inputs={
  connected:['Connected business calls',100,0,5000],
  missed:['Operator answered, business did not',100,0,5000],
  talk:['Conversation per connection (seconds)',300,1,3540],
  setup:['Operator time before connection (seconds)',30,0,60],
  missTime:['Operator time per missed business (seconds)',30,1,120],
  recorded:['Connected minutes recorded (%)',100,0,100],
  retained:['Previous recordings still stored (minutes)',0,0,500000],
  inbound:['Incoming minutes on the local number',0,0,500000],
  forwarded:['Incoming minutes forwarded to a mobile',0,0,500000],
  budget:['Monthly planning budget (£), optional','',0,1000000,2]
};
const pricing={
  rent:['UK local number per month ($)',3.50,0,1000,4],
  mobile:['Operator mobile per minute ($)',0.0305,0,10,6],
  local:['Business landline per minute ($)',0.0158,0,10,6],
  media:['Recording per minute ($)',0.0025,0,10,6],
  storage:['Storage per minute per month ($)',0.0005,0,10,6],
  receive:['Incoming local per minute ($)',0.0100,0,10,6],
  transcript:['Optional transcription per recorded minute ($)',0,0,10,6],
  fx:['Sterling per US dollar (£)',0.7817,0.0001,10,6]
};
const fields={...inputs,...pricing};
export const defaults=Object.freeze(Object.fromEntries(Object.entries(fields).map(([k,f])=>[k,f[1]])));
const money=currency=>new Intl.NumberFormat('en-GB',{style:'currency',currency});
const gb=money('GBP'),us=money('USD');
const pounds=v=>gb.format(v),dollars=v=>us.format(v);
const whole=n=>n.toLocaleString('en-GB');
export function estimate(p){
  const v={};
  for(const [k,[label,,min,max,digits=0]] of Object.entries(fields)){
    const s=String(p[k]??'').trim();
    if(k==='budget'&&!s){v.budget=null;continue}
    if(!/^(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)$/.test(s)||(s.split('.')[1]?.length||0)>digits||+s<min||+s>max)
      throw RangeError('Check “'+label+'”. Use '+min+' to '+max+(digits?', up to '+digits+' decimals.':' in whole numbers.'));
    v[k]=Number(s);
  }
  if(v.forwarded>v.inbound)throw RangeError('Forwarded minutes cannot exceed incoming minutes in this model.');
  const operator=v.connected*Math.ceil((v.talk+v.setup)/60)+v.missed*Math.ceil(v.missTime/60);
  const business=v.connected*Math.ceil(v.talk/60);
  const audio=Math.ceil(business*v.recorded/100);
  const micro=unit=>Math.round(unit*1e6);
  const costs=[
    ['One UK local number',micro(v.rent)],
    ['Callbacks to operator · '+whole(operator)+' min',operator*micro(v.mobile)],
    ['Business line · '+whole(business)+' min',business*micro(v.local)],
    ['Recording · '+whole(audio)+' min',audio*micro(v.media)],
    ['Storage · '+whole(audio+v.retained)+' min',(audio+v.retained)*micro(v.storage)],
    ['Incoming and forwarded calls',v.inbound*micro(v.receive)+v.forwarded*micro(v.mobile)],
    ['Optional transcription',audio*micro(v.transcript)]
  ];
  const usd=costs.reduce((sum,row)=>sum+row[1],0)/1e6;
  const gbp=usd*v.fx;
  return {operator,business,audio,usd,gbp,perCall:v.connected?gbp/v.connected:null,
    remaining:v.budget===null?null:v.budget-gbp,costs:costs.map(([k,u])=>[k,u/1e6])};
}

export async function readiness(host=globalThis){
  const api=host.navigator?.mediaDevices,ua=host.navigator?.userAgentData;
  const secure=host.isSecureContext===true;
  const compatible=secure&&!!(api?.getDisplayMedia&&api?.getUserMedia&&host.MediaRecorder&&host.AudioContext);
  const google=secure&&/^\d+-[a-z0-9-]+\.apps\.googleusercontent\.com$/i.test(host.AUREL_CONFIG?.googleMeetClientId||'');
  let model=false,speech=false;
  try{
    const en={type:'text',languages:['en']};
    model=secure&&!!host.AudioContext&&await host.LanguageModel?.availability({expectedInputs:[en,{type:'audio'}],expectedOutputs:[en]})==='available';
  }catch{}
  try{
    const Engine=host.SpeechRecognition||host.webkitSpeechRecognition;
    if(secure&&host.AudioContext&&ua?.mobile===false&&['Windows','Linux','macOS','Chrome OS'].includes(ua.platform)
      &&ua.brands?.some(b=>b.brand==='Chromium'&&Number.parseInt(b.version,10)>=135)
      &&Engine?.available&&'processLocally' in Engine.prototype){
      for(const lang of ['en-GB','en-US'])if(await Engine.available({langs:[lang],processLocally:true})==='available'){speech=true;break}
    }
  }catch{}
  return {secure,compatible,google,model,speech};
}
const fixtures={
  telephone:'Customer: Job sheets delay our invoices every week.\nAurel: Who can check the timing?\nCustomer: I will check the handover by Friday.',
  meet:'00:00:17\nCustomer: We retype job details into two spreadsheets.\n00:00:30\nCustomer: We will review the forms on Monday.',
  objection:'Customer: We have a backlog of quotes.\nCustomer: Please stop recording and do not call again.'
};
export async function rehearse(which,signal){
  if(!Object.hasOwn(fixtures,which))throw Error('Unknown demonstration');
  const input=which==='meet'?normaliseMeetText(fixtures.meet):fixtures[which];
  const result=await analyse(input,signal);
  signal.throwIfAborted();
  if(result.hold)return {hold:true};
  const hits=result.hits.filter(h=>h.speaker==='Customer'&&!h.verifySpeaker);
  if(!hits.length)throw Error('No excerpts available');
  const company='Fictional trade business',body=draft(company,hits);
  const source={state:'Approved',body,method:which==='meet'?'Meet':'Telephone',recorded:'2026-12-23'};
  return {input,body,follow:compose('Follow-up',company,[source]),proposal:compose('Proposal',company,[source])};
}

export function phonePlan({root,esc}){
  const life=new AbortController(),opts={signal:life.signal};
  let demo=null;
  const live=()=>!life.signal.aborted&&root.isConnected;
  const q=k=>root.querySelector('[data-plan="'+k+'"]');
  const btn=(key,copy)=>`<button type="button" data-plan-click="${key}">${copy}</button>`;
  const link=(href,label)=>`<a href="${href}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  const items=group=>Object.entries(group).map(([k,[label,v,min,max,d=0]])=>`<label>${esc(label)}<input autocomplete="off" type="text" inputmode="${d?'decimal':'numeric'}" data-plan="${k}" value="${esc(v)}" maxlength="14"></label>`).join('');
  const stat=(description,value)=>`<div class="ops-stat"><strong>${esc(value)}</strong><span>${esc(description)}</span></div>`;
  const row=(label,value)=>`<div class="ops-item"><div>${esc(label)}</div><b>${esc(value)}</b></div>`;
  const update=()=>{
    try{
      const e=estimate(Object.fromEntries(Object.keys(fields).map(k=>[k,q(k).value])));
      q('totals').innerHTML='<div class="ops-stats">'+stat('Monthly estimate',pounds(e.gbp))+stat('US dollar total',dollars(e.usd))+
        stat('Cost per connection',e.perCall===null?'—':pounds(e.perCall))+
        stat(e.remaining===null?'Optional budget':e.remaining<0?'Over budget':'Budget remaining',e.remaining===null?'Unset':pounds(Math.abs(e.remaining)))+'</div>';
      q('breakdown').innerHTML=e.costs.map(([label,value])=>row(label,dollars(value))).join('');
    }catch(error){
      q('totals').innerHTML='<p class="warn">'+esc(error.message)+'</p>';
      q('breakdown').replaceChildren();
    }
  };
  const device=async()=>{
    const r=await readiness();
    if(!live())return;
    q('device').innerHTML=row('Secure page',r.secure?'Detected':'Unavailable')+
      row('Browser tab audio capture',r.compatible?'Browser APIs detected':'Use manual import')+
      row('On-device audio processing',r.model?'Model available':r.speech?'Local speech available':'Use transcript or notes')+
      row('Direct Meet import',r.google?'Client ID present · sign-in untested':'Use exported transcript');
  };
  const practice=async which=>{
    demo?.abort();demo=null;
    if(which==='clear'){q('sample').replaceChildren();return}
    const local=new AbortController();demo=local;
    q('sample').textContent='Reviewing fictional conversation…';
    try{
      const result=await rehearse(which,local.signal);
      if(!live()||local.signal.aborted)return;
      if(result.hold){
        q('sample').innerHTML='<p class="warn">Objection detected. No draft created. In a real call, stop recording, end contact and use the objection process in Trade calls.</p>';
        return;
      }
      q('sample').innerHTML='<h3>Fictional exercise · no CRM changes</h3>'+
        [['Sample transcript',result.input],['Next steps',result.body.nextSteps],['Suggested follow-up',result.follow],['Proposal outline',result.proposal]]
          .map(([heading,value])=>`<div><b>${heading}</b><p class="ops-text">${esc(value)}</p></div>`).join('');
    }catch{if(live()&&!local.signal.aborted)q('sample').textContent='Exercise unavailable. Review manual notes in Conversations.'}
  };
  root.innerHTML=`<section class="ops-banner"><div><div class="eyebrow">UK telephone planning</div><h2>Budget for both sides of a callback</h2>
  <p>Sales Pro would ring your mobile first. After you press 1, it checks the business again before connecting. Both connections can incur charges. This planner cannot place calls or enable recording.</p></div></section>
  <div class="row ops-between"><h2>Monthly team estimate</h2><div class="row">${btn('small','12 connected')}${btn('medium','100 connected')}${btn('large','300 connected')}${btn('reset','Reset example')}</div></div>
  <div data-plan="totals" role="status" aria-live="polite"></div>
  <div class="grid">
    <section class="panel stack"><h3>Volume assumptions</h3>
    <p class="muted">Examples assume one missed business for each connection. Replace with your team’s monthly figures. Budget warnings are for planning only.</p>
    <div class="grid">${items(inputs)}</div>
    <details><summary>Rates and currency</summary><div class="stack"><div class="grid">${items(pricing)}</div>
    <p>Standard UK prices checked 23 December 2026. Twilio lists $3.50 for a local number and $1.15 in its incoming table. We budget $3.50. Verify the exact number, network and destination in the Console. Special destinations and origin surcharges may cost more.</p>
    <p>The sample uses £0.7817 per dollar from 22 December 2026. Adjust for your payment method. Provider transcription is optional and excluded by default. Twilio lists $0.05 per minute for its recording transcription option. Enter your specific quoted rate if you add a service.</p>
    <p>${link('https://www.twilio.com/en-us/voice/pricing/gb','Twilio UK pricing')} · ${link('https://www.bankofengland.co.uk/boeapps/database/Rates.asp?into=USD','Bank of England reference rates')}</p>
    </div></details>
    <small>Changes last until you leave. All figures are illustrative and exclude taxes, card fees, extra services and non-standard destinations.</small></section>
    <section class="panel stack"><h3>Monthly breakdown</h3><div data-plan="breakdown"></div>
    <p class="muted">Each outbound call is rounded up separately to whole minutes. Operator time includes setup and unsuccessful attempts after you answer. Include voicemail connections in the answered count. Enter inbound minutes after rounding.</p>
    <p class="muted">The example budgets a full month of storage for all recorded minutes plus existing recordings. The 24-hour CRM access window does not delete provider copies.</p>
    <div class="warn"><b>Can we use the free trial?</b><p>A 30-day trial includes 75 voice minutes across up to five verified numbers in one country. Calls are limited to ten minutes. Twilio blocks the second-number connection used here during the trial. An upgraded account is needed for an end-to-end test.</p></div>
    <p>${link('https://www.twilio.com/docs/usage/tutorials/how-to-use-your-free-trial-account','Trial allowance')} · ${link('https://www.twilio.com/docs/usage/trials/try-out-voice','Voice restrictions')} · ${link('https://help.twilio.com/articles/223132367-How-Much-Does-Call-Forwarding-Cost-on-Twilio-Voice-Accounts','Billing examples')}</p></section>
  </div>
  <div class="grid">
    <section class="panel stack"><h3>Check this device</h3>
    <div data-plan="device" role="status">Checking browser support…</div>
    <p>These checks request no device permissions. Verify audio quality and speaker accuracy on the actual equipment. A normal mobile call is outside browser capture.</p>
    <div class="row">${btn('check','Check again')}<button type="button" data-nav="conversations">Open Conversations</button></div></section>
    <section class="panel stack"><h3>Before activation</h3><ol>
    <li>Confirm which partnership details Twilio accepts for a UK local number, then agree a spending limit and route for return calls.</li>
    <li>Check both operator mobiles, the displayed business number, callback signatures and account access. Keep recording disabled until notice, agreement, media protection and deletion are verified.</li>
    <li>Use an isolated internal test with approved numbers. Test refusal, hang-up, permission withdrawal and deletion. Keep campaign restrictions in force.</li>
    <li>For direct Meet import, authorise read-only Meet access for the CRM web client. Test the correct company, meeting and date.</li>
    </ol><p>${link('https://www.twilio.com/en-us/guidelines/gb/regulatory','UK number requirements')} · ${link('https://developers.google.com/workspace/meet/api/guides/authenticate-authorize','Meet access')}</p></section>
  </div>
  <section class="panel stack"><div class="eyebrow">Practice only</div><h3>Try the conversation workflow</h3>
  <p>Use a fictional transcript to see how a reviewed note would feed a follow-up and proposal. This exercise simulates the review decision. It never records audio, saves a note, sends a message or contacts a provider.</p>
  <div class="row">${btn('telephone','Phone sample')}${btn('meet','Meet sample')}${btn('objection','Test an objection')}${btn('clear','Clear example')}</div>
  <div class="stack" data-plan="sample" role="status"></div></section>`;
  root.addEventListener('input',e=>{if(Object.hasOwn(fields,e.target.dataset.plan))update()},opts);
  root.addEventListener('click',e=>{
    const cmd=e.target.closest('button[data-plan-click]')?.dataset.planClick;
    if(!cmd)return;
    if(cmd==='check'){void device();return}
    if(['clear','telephone','meet','objection'].includes(cmd)){void practice(cmd);return}
    if(cmd==='reset'){for(const k of Object.keys(fields))q(k).value=defaults[k]}
    else if(['small','medium','large'].includes(cmd))q('connected').value=q('missed').value=({small:12,medium:100,large:300})[cmd];
    update();
  },opts);
  function stop(){if(life.signal.aborted)return;life.abort();demo?.abort();root.replaceChildren()}
  window.addEventListener('pagehide',stop,opts);
  update();void device();
  return {stop,dirty:()=>false};
}
