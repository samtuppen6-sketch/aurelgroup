// Provider callbacks only. No customer number is supplied by or returned to this component.
export function bridge({root,db,firm,esc,notify,onAudio,canImport}){
  const life=new AbortController();
  let latest=null,active=false,busy=false,poll=0,requestId='',attempted=false;
  const live=()=>!life.signal.aborted&&root.isConnected;
  const get=k=>root.querySelector('[data-bridge="'+k+'"]');
  const names={reserved:'Preparing callback',claimed:'Answer your phone and press 1 to connect',
    connecting:'Calling the business',answered:'Connected · recording off',starting:'Starting recording',
    recording:'Recording in progress',stopping:'Stopping recording',stopped:'Recording stopped',ended:'Call ended'};
  const btn=(k,label,cls='')=>'<button type="button" class="btn '+cls+'" data-bridge="'+k+'" hidden>'+label+'</button>';
  root.innerHTML='<fieldset class="v-review"><legend>Telephone · business callback</legend>'+
   '<p>Sales Pro checks your assignment and screening before calling your phone. Answer and press 1 to connect to the business. No recording starts automatically.</p>'+
   '<strong role="status" data-bridge="message">Checking availability…</strong>'+
   '<div class="v-row">'+btn('status','Refresh call status')+btn('reserve','Call through Aurel','primary')+
   btn('stop','Stop recording','v-stop')+btn('hangup','End call','v-stop')+'</div>'+
   '<div data-bridge="consent" hidden><label>Purpose, basis and notice<textarea rows="2" maxlength="500" data-bridge="permission" spellcheck="false" placeholder="Briefly record why and how everyone agreed. Omit personal details."></textarea></label>'+
   '<label class="v-check"><input type="checkbox" data-bridge="agree">Everyone agreed to this recording, transcription, retention and review. I will stop immediately on request.</label>'+
   btn('record','Start approved recording')+'</div>'+
   '<p data-bridge="safety" hidden>Closing the page does not hang up. For an objection, stop recording immediately and record the objection in Trade calls. If unsure, hang up on the handset.</p>'+
   '<div class="v-row">'+btn('fetch','Load protected audio into review')+btn('erase','Delete provider recording')+'</div>'+
   '<small data-bridge="media" hidden>Use Telephone and Recording or transcript mode. Check permissions first. Importing audio leaves the provider copy in place. Delete it separately. The CRM link expires after 24 hours and can be replaced by a new call.</small></fieldset>';
  const render=(result,warning='')=>{
    if(!live())return;
    clearTimeout(poll);
    const s=result?.state,available=!warning&&result?.enabled===true,media=!warning&&Boolean(result?.has_audio);
    active=Boolean(result?.session&&s&&s!=='ended');
    const canRecord=available&&active&&s==='answered'&&result.allowed===true&&result.recording===true;
    if(result?.session!==latest?.session||!canRecord){get('permission').value='';get('agree').checked=false}
    latest=result;
    const fallback='Callback service unavailable or disabled. Use approved typed notes or a permitted telephone export.';
    const status=active?names[s]||'Check call status':!available?fallback:media?'Recording ready to review.':
      result.allowed===true?(s==='ended'?'Last call ended. ':'')+'Callback available after a fresh check.':'Calling held. Check assignment, screening and permissions.';
    get('message').textContent=warning||status;
    const controls={status:true,reserve:available&&result.allowed===true&&!active&&!media&&!attempted,
      consent:canRecord,record:canRecord,safety:active||attempted,hangup:active&&s!=='reserved',
      stop:active&&s==='recording',media,fetch:media&&typeof onAudio==='function',erase:media};
    for(const [key,visible] of Object.entries(controls))get(key).hidden=!visible;
    if(active)poll=setTimeout(()=>run('status'),5000);
  };
  const send=async body=>{
    const {data,error}=await db.functions.invoke('aurel-voice-bridge',{body:{firm,...body}});
    if(error||!data)throw Error();
    return data;
  };
  async function run(cmd){
    if(!live()||busy)return;
    clearTimeout(poll);
    busy=true;
    const buttons=root.querySelectorAll('button');
    for(const b of buttons)b.disabled=true;
    try{
      if(cmd!=='status'){
        if(!latest||get(cmd).hidden)return;
        const body={cmd,session:latest.session,confirmed:true};
        if(cmd==='reserve'){
          if(!window.confirm('Call your registered phone now? Press 1 on your phone to connect the business. The provider charges for calls.'))return;
          requestId=crypto.randomUUID();body.session=requestId;attempted=true;
        }
        if(cmd==='record'){
          body.permission=get('permission').value.trim();
          if(!get('agree').checked||body.permission.length<15){
            notify('Confirm agreement and record the purpose, basis and notice first.',true);return;
          }
          if(!window.confirm('Start recording this call now with everyone’s permission?'))return;
        }
        if(cmd==='erase'&&!window.confirm('Permanently delete the provider recording? This does not delete local audio, saved notes or other copies.'))return;
        if(cmd==='fetch'&&(typeof canImport!=='function'||!canImport())){
          notify('Choose Telephone and confirm recording review permissions before loading audio.',true);
          return;
        }
        if(cmd==='fetch'&&!window.confirm('Load the authorised recording into this review tab? Confirm everyone agreed to transcription and review.'))return;
        get('message').textContent='Waiting for confirmation…';
        const out=await send(body);
        if(!live())return;
        if(cmd==='fetch'){
          if(!canImport()||!(out instanceof Blob)||!out.size||out.size>128*1024*1024)throw Error();
          const ok=await onAudio(new File([out],'telephone.mp3',{type:'audio/mpeg'}));
          if(ok===false)notify('Select Telephone and confirm recording review permissions before importing.',true);
        }else if(out.ok!==true)throw Error();
        if(cmd==='erase')notify('Provider recording deleted. Manage local copies separately.');
      }
      if(!live())return;
      const updated=await send({cmd:'status'});
      if(updated.session===requestId||cmd==='status'&&updated.allowed===true)attempted=false;
      render(updated);
    }catch{
      if(!live())return;
      const unknown=active||attempted||cmd!=='status';
      render(latest,unknown?'Unconfirmed. If the call or recording may be active, hang up on your phone now. Refresh before any further action.':
        'Callback status unavailable. Refresh to retry or use approved typed notes.');
      if(unknown)notify('Action unconfirmed. Check the handset and provider before retrying.',true);
    }finally{
      busy=false;
      if(live()){
        for(const b of buttons)b.disabled=false;
        if(active){clearTimeout(poll);poll=setTimeout(()=>run('status'),5000)}
      }
    }
  }
  root.addEventListener('click',e=>{
    const button=e.target.closest('button[data-bridge]');
    if(button&&!button.hidden&&!button.disabled)run(button.dataset.bridge);
  },{signal:life.signal});
  window.addEventListener('beforeunload',e=>{
    if(active||attempted){e.preventDefault();e.returnValue=''}
  },{signal:life.signal});
  run('status');
  return {dirty:()=>active||attempted||busy,stop(){life.abort();clearTimeout(poll);latest=null;root.replaceChildren()}};
}
