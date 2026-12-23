// Explicit one-conference import. No background access, persistent token or CRM writes.
const scope='https://www.googleapis.com/auth/meetings.space.readonly';
const domain='aurelgroup.ai';
const max=180000;
class MeetError extends Error {}
function requireThat(ok,msg='Meet data was incomplete. Try the authorised text export instead.') {
  if(!ok)throw new MeetError(msg);
}
export function meetCode(input){
  const match=String(input).trim().match(/^(?:https:\/\/meet\.google\.com\/)?([a-z]{3}-[a-z]{4}-[a-z]{3})\/?(?:[?#][^\s]*)?$/i);
  requireThat(match,'Use the Google Meet link or the ten-letter code, such as abc-defg-hij.');
  return match[1].toLowerCase();
}
const lineTime=/^\d{1,3}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?$/;
export function normaliseMeetText(input){
  requireThat(typeof input==='string'&&input.trim()&&!input.includes('\0')&&input.length<=max,
    'Use a non-empty plain text transcript up to 180,000 characters.');
  let stamp='';
  const result=[];
  const rows=input.replace(/^\uFEFF/,'').split(/\r\n|\r|\n/);
  for(const [index,raw] of rows.entries()){
    let row=raw.trim();
    if(!row||/^WEBVTT$/i.test(row))continue;
    const cue=row.match(/^([\d:.,]+)\s+-->\s+[\d:.,]+/);
    if(cue&&lineTime.test(cue[1])){stamp=cue[1].replace(',','.');continue}
    if(lineTime.test(row)){stamp=row.replace(',','.');continue}
    // A number spoken on its own line can be a quantity or price. Only strip cue IDs.
    if(/^\d+$/.test(row)&&!rows[index-1]?.trim()&&/^\s*[\d:.,]+\s+-->\s+[\d:.,]+/.test(rows[index+1]))continue;
    row=row.replace(/^<v(?:\.[^\s>]+)?\s+([^>]+)>\s*/,'$1: ').replace(/<\/v>/gi,'');
    const timed=row.match(/^\[?(\d{1,3}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)\]?\s+(.+)$/);
    if(timed){stamp=timed[1].replace(',','.');row=timed[2]}
    const labelled=row.match(/^([^:\d<>]{1,35})\s+\((\d{1,3}:\d{2}(?::\d{2})?)\):?\s*(.*)$/);
    if(labelled){stamp=labelled[2];row=labelled[1]+': '+labelled[3]}
    result.push((stamp?'['+stamp+'] ':'')+row);
    stamp='';
  }
  const out=result.join('\n');
  requireThat(out&&out.length<=max,'Check the complete export and its length. No partial transcript was loaded.');
  return out;
}

const resource=(name,parent='')=>typeof name==='string'&&name.startsWith(parent)&&/^[a-zA-Z0-9_-]{1,512}$/.test(name.slice(parent.length));
const time=x=>typeof x==='string'?Date.parse(x):NaN;
function elapsed(ms){
  const t=Math.max(0,Math.floor(ms/1000));
  return [Math.floor(t/3600),Math.floor(t/60)%60,t%60].map(i=>String(i).padStart(2,'0')).join(':');
}
export function meetReader(token,signal,transport=fetch){
  async function get(path,parameters={}){
    signal.throwIfAborted();
    const url=new URL('https://meet.googleapis.com/v2/'+path);
    url.search=new URLSearchParams(parameters);
    const response=await transport(url.href,{method:'GET',headers:{Authorization:'Bearer '+token},
      cache:'no-store',referrerPolicy:'no-referrer',redirect:'error',credentials:'omit',signal});
    requireThat(response.ok,({401:'Google access expired. Connect again.',403:'Google denied access. Check the organiser account and Meet API permissions.',404:'Meeting or transcript unavailable. Check the link or use a text export.',429:'Meet is busy. Please try later.'})[response.status]||'Meet could not complete this request.');
    const body=await response.json();signal.throwIfAborted();
    requireThat(body&&typeof body==='object'&&!Array.isArray(body));return body;
  }
  async function* pages(path,key,params={}){
    const seen=new Set();let cursor='';
    do{
      requireThat(!seen.has(cursor)&&seen.size<100,'This meeting is too large or a page repeated. Use a checked text export.');
      seen.add(cursor);
      const page=await get(path,{pageSize:'100',...params,...(cursor?{pageToken:cursor}:{})});
      requireThat(Array.isArray(page[key]??[]));
      yield* page[key]??[];
      cursor=page.nextPageToken??'';requireThat(typeof cursor==='string'&&cursor.length<4096);
    }while(cursor);
  }
  let found=[];
  async function find(input){
    found=[];
    const code=meetCode(input);
    const space=await get('spaces/'+code,{fields:'name,meetingCode'});
    requireThat(resource(space.name,'spaces/')&&space.meetingCode===code,'The meeting space could not be verified.');
    const list=[];
    for await(const c of pages('conferenceRecords','conferenceRecords',{filter:'space.name = "'+space.name+'"'})){
      requireThat(resource(c.name,'conferenceRecords/')&&c.space===space.name);
      if(c.endTime&&time(c.endTime)>=time(c.startTime))list.push({name:c.name,start:time(c.startTime),end:time(c.endTime)});
    }
    found=list.sort((a,b)=>b.start-a.start);
    return found.map(({start,end})=>({start,end}));
  }
  async function read(index){
    const c=Number.isInteger(index)?found[index]:null;
    requireThat(c,'Choose a completed meeting.');
    const parts=[];
    for await(const t of pages(c.name+'/transcripts','transcripts')){
      requireThat(resource(t.name,c.name+'/transcripts/'));
      requireThat(t.state==='FILE_GENERATED','One or more transcript sections are still processing. Try later.');
      parts.push(t.name);
    }
    requireThat(parts.length,'No transcript is available. Check whether transcription was enabled or use a text export.');
    const speakers=new Map();
    for await(const p of pages(c.name+'/participants','participants',{fields:'nextPageToken,participants(name,signedinUser(displayName))'})){
      requireThat(resource(p.name,c.name+'/participants/'));
      const label=String(p.signedinUser?.displayName||'').replace(/[\r\n:\[\]<>]/g,' ').replace(/\s+/g,' ').trim().slice(0,35);
      speakers.set(p.name,label||'Speaker '+(speakers.size+1));
    }
    const seen=new Set(),lines=[];let size=0;
    for(const part of parts){
      const before=lines.length;
      for await (const entry of pages(part+'/entries','transcriptEntries')){
        requireThat(resource(entry.name,part+'/entries/')&&resource(entry.participant,c.name+'/participants/'));
        const start=time(entry.startTime);
        requireThat(start>=c.start-1000&&start<=c.end+1000&&typeof entry.text==='string'&&entry.text.trim());
        requireThat(!seen.has(entry.name),'Meet returned a repeated entry. Reconnect to load a consistent transcript.');
        seen.add(entry.name);
        if(!speakers.has(entry.participant))speakers.set(entry.participant,'Speaker '+(speakers.size+1));
        const text='['+elapsed(start-c.start)+'] '+speakers.get(entry.participant)+': '+entry.text.trim().replace(/\s+/g,' ');
        size+=text.length+(lines.length?1:0);
        requireThat(size<=max,'Transcript exceeds 180,000 characters. Use a shorter authorised export.');
        lines.push({start,text});
      }
      requireThat(lines.length>before,'A transcript section has no entries. Check the original in Drive.');
    }
    signal.throwIfAborted();
    return lines.sort((a,b)=>a.start-b.start).map(l=>l.text).join('\n');
  }
  return {find,read};
}

function loadGoogle(signal){
  if(globalThis.google?.accounts?.oauth2)return Promise.resolve();
  return new Promise((resolve,reject)=>{
    const tag=document.createElement('script');
    tag.src='https://accounts.google.com/gsi/client';tag.async=true;tag.referrerPolicy='no-referrer';
    const abort=()=>{tag.remove();finish(false)};
    const timer=setTimeout(abort,15000);
    function finish(ok){
      clearTimeout(timer);signal.removeEventListener('abort',abort);tag.onload=tag.onerror=null;
      ok?resolve():reject(new MeetError('Google sign-in did not load. Use a permitted export or check site permissions.'));
    }
    signal.addEventListener('abort',abort,{once:true});
    tag.onload=()=>finish(!!globalThis.google?.accounts?.oauth2);tag.onerror=abort;
    document.head.append(tag);
  });
}
export function requestMeetToken(id,signal,gis=globalThis.google?.accounts?.oauth2){
  return new Promise((resolve,reject)=>{
    signal.throwIfAborted();
    const fail=()=>finish(null);
    const timer=setTimeout(fail,90000);
    function finish(response){
      clearTimeout(timer);signal.removeEventListener('abort',fail);
      if(!signal.aborted&&response?.access_token&&!response.error&&response.hd===domain&&
        response.scope?.split(/\s+/).includes(scope)&&Number(response.expires_in)>30){
        resolve({token:response.access_token,lifetime:Math.min(300000,Number(response.expires_in)*1000-15000)});
      }else reject(new MeetError('Connect your Aurel Workspace account and allow read-only Meet access. Check popup settings if the window did not open.'));
    }
    signal.addEventListener('abort',fail,{once:true});
    try{
      gis.initTokenClient({client_id:id,scope,include_granted_scopes:false,hd:domain,prompt:'select_account',
        callback:finish,error_callback:fail}).requestAccessToken();
    }catch{fail()}
  });
}

export function meet({root,esc,notify,onText,company,allowed=()=>true}){
  const life=new AbortController(),opts={signal:life.signal};
  const id=globalThis.AUREL_CONFIG?.googleMeetClientId;
  const configured=/^\d+-[a-z0-9-]+\.apps\.googleusercontent\.com$/i.test(id||'')&&globalThis.isSecureContext;
  const panel=document.createElement('details');
  panel.innerHTML=`<summary>Google Meet transcript</summary>
    <p>Check the meeting and speakers for <strong>${esc(company)}</strong>. Only import material everyone agreed to share. Review text here before saving any notes.</p>
    ${configured?`<label>Meet link or code<input data-m="code" autocomplete="off" spellcheck="false" placeholder="abc-defg-hij"></label>
    <p>Google authorisation gives read-only access to Meet records. This tool requests the meeting you specify. Close this section to clear local access.</p>
    <div class="v-row"><button type="button" class="btn" data-m="find">Prepare Google sign-in</button><button type="button" class="btn" data-m="cancel" hidden>Disconnect</button></div>
    <label data-m="choices" hidden>Completed meeting · UK time<select data-m="list"></select></label>`:
    '<p>Direct Google access is not configured here. In the organiser’s Drive, open the Meet transcript and copy the conversation or download it as plain text.</p>'}
    <label>Paste a Google Docs, TXT, VTT or SRT transcript<textarea data-m="paste" rows="4" autocomplete="off" spellcheck="false"></textarea></label>
    <label>Or select a transcript file<input type="file" data-m="local" accept=".txt,.vtt,.srt"></label>
    <label class="v-check"><input type="checkbox" data-m="authorised"> I checked this meeting, date and company and have authority to import this transcript for ${esc(company)}.</label>
    <button type="button" class="btn" data-m="import" disabled>Load for review</button>
    <p data-m="progress" role="status" aria-live="polite"></p>`;
  root.append(panel);
  const q=k=>panel.querySelector('[data-m="'+k+'"]');
  const live=()=>!life.signal.aborted&&panel.isConnected&&panel.open&&allowed()&&!panel.closest('fieldset[disabled]');
  let session=null,reader=null,timer,busy=false,ready=!!globalThis.google?.accounts?.oauth2;
  const status=t=>{q('progress').textContent=t};
  const picked=()=>q('list')?.value||'';
  function refresh(){
    const file=q('local').files?.[0],paste=q('paste').value.trim();
    q('local').disabled=!!(busy||paste||picked());
    q('paste').disabled=!!(busy||file||picked());
    q('authorised').disabled=busy;
    q('import').disabled=busy||!q('authorised').checked||!(file||paste||picked());
    if(configured){
      q('code').disabled=!!(busy||file||paste||reader);
      q('find').disabled=q('code').disabled;
      q('find').textContent=ready?'Connect and find meetings':'Prepare Google sign-in';
      q('list').disabled=!!(busy||file||paste);
      q('cancel').hidden=!session;
    }
  }
  function reset(){
    session?.abort();session=null;reader=null;clearTimeout(timer);busy=false;
    if(configured){q('list').replaceChildren();q('choices').hidden=true;q('code').value=''}
    q('paste').value=q('local').value='';q('authorised').checked=false;status('');refresh();
  }
  async function run(action){
    if(action==='cancel'){reset();return}
    if(!live()||busy)return;
    if(action==='find'){session?.abort();reader=null;clearTimeout(timer)}
    session=action==='find'||!session?new AbortController():session;
    const signal=session.signal;
    const valid=()=>!signal.aborted&&live();
    busy=true;refresh();
    try{
      if(action==='find'){
        const code=meetCode(q('code').value);
        if(!ready){
          status('Preparing Google sign-in…');
          await loadGoogle(signal);
          if(valid()){ready=true;status('Ready. Choose Connect and find meetings.')}
          return;
        }
        status('Choose your Aurel Google account…');
        const grant=await requestMeetToken(id,signal);
        if(!valid())return;
        timer=setTimeout(()=>{if(!signal.aborted){reset();status('Local access expired. Connect again.')}},grant.lifetime);
        const api=meetReader(grant.token,signal);
        status('Finding completed meetings…');
        const list=await api.find(code);
        if(!valid())return;
        requireThat(list.length,'No completed meetings found for this code. Check the account and link.');
        const date=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',dateStyle:'medium',timeStyle:'medium'});
        q('list').replaceChildren(new Option('Choose a date and time',''));
        list.forEach(({start,end},i)=>q('list').add(new Option(date.format(start)+' · '+Math.ceil((end-start)/60000)+' min',String(i))));
        reader=api;q('choices').hidden=false;q('authorised').checked=false;
        status('Select the exact meeting. The transcript will only load after confirmation.');
      }else{
        if(!q('authorised').checked)return;
        const index=picked(),file=q('local').files?.[0];
        let text;
        status('Checking the complete transcript…');
        if(index){
          requireThat(reader);text=await reader.read(Number(index));
        }else if(file){
          requireThat(/\.(txt|srt|vtt)$/i.test(file.name)&&file.size>0&&file.size<=max*4,'Use a UTF-8 TXT, SRT or VTT file.');
          text=normaliseMeetText(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()));
        }else text=normaliseMeetText(q('paste').value);
        if(!valid()||!q('authorised').checked||index!==picked())return;
        const ok=onText(text);
        if(ok===false||signal.aborted)return;
        reset();status('Loaded for review. Check speaker labels, dates and any transcription errors.');
      }
    }catch(err){
      if(valid())status(err instanceof MeetError?err.message:'Could not complete the import. Use UTF-8 text or reconnect to Meet.');
    }finally{if(!signal.aborted){busy=false;refresh()}}
  }
  panel.addEventListener('click',e=>{
    const key=e.target.closest('button')?.dataset.m;
    if(['find','cancel','import'].includes(key)){e.stopPropagation();void run(key)}
  },opts);
  const edit=e=>{
    if(e.target.dataset.m!=='authorised')q('authorised').checked=false;
    refresh();
  };
  panel.addEventListener('input',edit,opts);
  panel.addEventListener('change',edit,opts);
  panel.addEventListener('toggle',()=>{if(!panel.open)reset()},opts);
  function stop(){if(life.signal.aborted)return;life.abort();reset();panel.remove()}
  window.addEventListener('pagehide',stop,opts);
  return {stop,dirty:()=>!life.signal.aborted&&!!(busy||q('paste').value||q('local').value)};
}
