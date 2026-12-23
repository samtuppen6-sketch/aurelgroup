// The caller scopes notes to one company and checks live contact restrictions.
// Return plain text for an editable field. There is no send or save operation.
const restricted = /\b(?:unsubscribe\w*|opt(?:ed|ing)?[ -]?out|dnc|suppressed|off the record|leave (?:me|us) alone|contact (?:on hold|prohibited|refused)|no (?:permission|consent)|(?:contact|marketing|recording) objection|(?:requested|asked for) removal|(?:do not|don[’']t) (?:agree|consent)|(?:uncomfortable|unhappy) (?:being|with) [^.!?]{0,32}record\w*|(?:delete|erase) (?:the |this )?(?:recording|transcript)|not interested|no (?:further |more )?(?:contact|calls?|emails?|messages?|marketing|follow[ -]?ups?|outreach|recording)|(?:withdraw\w*|revok\w*|refus\w*|denied) (?:\w+ ){0,3}(?:consent|permission)|(?:consent|permission) (?:\w+ ){0,3}(?:withdrawn|revoked|refused|denied)|(?:remove|take) (?:me|us) (?:off|from)|(?:stop|cease|pause|avoid|never|do not|don['’]t|must not|should not|rather not|not to|no longer) (?:\w+ ){0,6}(?:contact\w*|call\w*|phone\w*|ring\w*|e?[ -]?mail\w*|message\w*|follow[ -]?up|send\w*|market\w*|outreach|record\w*|transcri\w*|consent|proceed)|object(?:s|ed|ion)? to (?:\w+ ){0,3}(?:contact\w*|call\w*|record\w*|market\w*|outreach|emails?))\b/i;
// Never carry the pricing field, fee language, contact details or delivery
// promises over to another document. Drop a whole line to preserve meaning.
const unsuitable = /[£$€@<>]|https?:|\d(?:[ ()+.-]*\d){8,}|\b(?:gbp|eur|usd|pounds?|fees?|price[ds]?|pricing|free of charge|guarantee\w*|promis\w*|commit(?:s|ted)? to|will|shall|definitely)\b|['’]ll\b/i;
const clean = s => typeof s==='string' ? s.replace(/\s+/g,' ').trim() : '';
function excerpt(value,limit=320,lines=1) {
  if(typeof value!=='string')return '';
  return value.split(/\r?\n/).map(clean)
    .filter(s=>s && s.length<=limit && !unsuitable.test(s)).slice(0,lines).join('\n');
}
function logged(note){
  const method=['Telephone','Meet','In person'].includes(note.method)?note.method:'Conversation';
  const time=Date.parse(note.recorded);
  return method+(Number.isFinite(time)?' · logged '+new Date(time).toLocaleDateString('en-GB',{
    day:'numeric',month:'short',year:'numeric',timeZone:'Europe/London'
  }):'');
}
const paragraphs = (...parts) => parts.filter(Boolean).join('\n\n');
const section = (label,text) => text && label+'\n'+text;

function followUp(name,body,summary){
  const saved=typeof body.followup==='string'?body.followup.trim():'';
  // Retain the approved wording as a unit. Removing individual lines could
  // change a qualification, or turn a question into a commitment.
  if(saved && saved.length<=900 && !unsuitable.test(clean(saved)))return saved;
  const question=excerpt(body.questions);
  const topic=summary.startsWith(name+' · ')?summary.slice(name.length+3):summary;
  const focus=topic.replace(/^Customer discussion covering /i,'').replace(/\. Confirm the impact and priority\.$/,'');
  return paragraphs(
    'Thank you for talking me through the work at '+name+'.',
    focus && 'Have I captured this correctly?\n“'+focus+'”',
    question.endsWith('?')?question:'What would you like to check first, and who should be involved?'
  );
}

export function compose(kind,company,notes) {
  const name=clean(company);
  if(!name || !Array.isArray(notes) || notes.length>5 || !['Action','Follow-up','Proposal'].includes(kind))return '';
  const chosen=notes.filter(n=>n?.state==='Approved' && n.body && typeof n.body==='object')
    .sort((a,b)=>(Date.parse(b.recorded)||0)-(Date.parse(a.recorded)||0));
  if(!chosen.length || chosen.some(n=>Object.values(n.body).some(v=>{
    const text=clean(v);
    return restricted.test(text)||/^(?:please )?stop[.!]?$/i.test(text);
  })))return '';
  const [recent,...older]=chosen;
  const {body}=recent;
  const summary=excerpt(body.summary,440);
  if(kind==='Follow-up')return followUp(name,body,summary);
  const evidence=excerpt(body.findings,480,2);
  const questions=excerpt(body.questions,320,2);
  const action=excerpt(body.nextSteps,440,3);
  const past=older.map(n=>{
    const earlier=excerpt(n.body.summary,320);
    return earlier && earlier!==summary ? logged(n)+' · '+earlier : '';
  }).filter(Boolean).join('\n');
  const prior=section('Earlier notes to check against the latest account',past);
  const header=kind+' · '+name+'\n'+logged(recent);
  if(kind==='Action')return paragraphs(
    header,summary,
    section('Next step to verify',action||questions||'Check the priority with the account owner.'),
    action && section('Open questions',questions),
    'Owner  [confirm]\nDue date  [confirm against the conversation]\nCompletion check  [record the outcome]',
    prior
  );
  return paragraphs(
    header,section('Context',summary),section('Evidence to confirm',evidence),
    section('Option for discussion',excerpt(body.solutions,440,2)||'[Define one change and a way to measure it.]'),
    section('Questions before agreeing scope',questions),
    section('Next decision',action||'Confirm the scope, decision maker and review date.'),
    prior
  );
}

// Input amounts are pounds. Use integer hundredths, round cost to pennies,
// then round the fee up to the first penny that meets the target margin.
function hundredths(raw) {
  if(typeof raw!=='number' && typeof raw!=='string')return null;
  const value=String(raw).trim();
  if(!/^(?:\d{1,12}(?:\.\d{1,2})?|\.\d{1,2})$/.test(value))return null;
  const [whole,part='']=value.split('.');
  return BigInt(whole||'0')*100n+BigInt(part.padEnd(2,'0'));
}
export function margin(days,dayCost,expenses,marginPct) {
  const [d,c,e,p]=[days,dayCost,expenses,marginPct].map(hundredths);
  if(!d||!c||e===null||p===null||p>=10000n)return null;
  const cost=(d*c+50n)/100n+e;
  const fee=(cost*10000n+9999n-p)/(10000n-p);
  if(!cost||fee>BigInt(Number.MAX_SAFE_INTEGER)/2n)return null;
  return {cost:Number(cost)/100,fee:Number(fee)/100,profit:Number(fee-cost)/100};
}
