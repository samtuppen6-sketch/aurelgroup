create or replace function aurel_calls.work(action_name text, arg jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 op text:=aurel_calls.actor(); boss boolean; firm uuid; item aurel_calls.prospects%rowtype; summary jsonb;
 dt date; link text; msg text; act text; due timestamptz; val numeric; n int; expected int; why text;
begin
 if op is null then raise exception 'This login is not authorised for the trade workspace' using errcode='42501'; end if;
 boss:=op='Sam';
 if action_name='list' then
  select jsonb_agg((to_jsonb(g)-'phone'-'brief'-'evidence')||g.brief||case when boss then jsonb_build_object('evidence',g.evidence) else '{}'::jsonb end order by g.priority)
  into summary from aurel_calls.gate g where boss or g.owner_name=op;
  return jsonb_build_object('operator',op,'admin',boss,'items',coalesce(summary,'[]'::jsonb),'asof',now());
 end if;
 if action_name='numbers' and boss then
   select jsonb_agg(phone order by priority) into summary from aurel_calls.gate where gate not in ('Do not contact','Closed','Identity changed','Research hold','Register match') and
    (register_date is null or register_date+28 <= (now() at time zone 'Europe/London')::date + 7);
   return coalesce(summary,'[]'::jsonb);
 end if;
 if action_name='screen' and boss then
   dt:=(arg->>'date')::date;link:=trim(arg->>'evidence');
   if dt is null or dt>(now() at time zone 'Europe/London')::date or dt+28<=(now() at time zone 'Europe/London')::date
      or coalesce(length(link),0) not between 3 and 180 or arg->>'confirmed' is distinct from 'true' or jsonb_typeof(arg->'rows') is distinct from 'array'
      then raise exception 'Check register date, evidence reference and confirmation'; end if;
   expected:=jsonb_array_length(arg->'rows');
   if expected not between 1 and 2000 or (select count(distinct b->>'phone') from jsonb_array_elements(arg->'rows') b)<>expected
     or exists(select 1 from jsonb_array_elements(arg->'rows') b where jsonb_typeof(b->'tps') is distinct from 'boolean' or jsonb_typeof(b->'ctps') is distinct from 'boolean')
     then raise exception 'Missing, duplicate or ambiguous results';end if;
   lock table aurel_calls.screenings in share row exclusive mode;
   insert into aurel_calls.screenings(phone,register_date,tps,ctps,provider,evidence,by_operator)
   select p.phone,dt,x.tps,x.ctps,'121prodata',link,op from
   jsonb_to_recordset(arg->'rows') x(phone text,tps boolean,ctps boolean)
   join aurel_calls.prospects p on p.phone=x.phone
   where not exists(select 1 from aurel_calls.screenings s where s.phone=x.phone and (s.register_date>dt or (s.register_date=dt and (s.ctps<>x.ctps or s.tps<>x.tps))));
   get diagnostics n=row_count;
   if n<>expected then raise exception 'Unknown number, newer screening, or conflicting results. Nothing saved.';end if;
   return jsonb_build_object('recorded',n);
 end if;
 firm:=(arg->>'id')::uuid;
 select * into item from aurel_calls.prospects p where p.id=firm and (boss or p.owner_name=op) for update;
 if not found then raise exception 'Record unavailable' using errcode='42501';end if;
 if action_name='history' then
  return coalesce((select jsonb_agg(e order by e.at_time desc) from (select at_time,actor,action,detail from aurel_calls.events where aurel_calls.events.firm=item.id order by at_time desc limit 60)e),'[]'::jsonb);
 end if;
 if action_name='objection' then
  insert into aurel_calls.objections(phone,reg,by_operator) values(item.phone,item.reg,op) on conflict do nothing;
  update public.aurel_companies set do_not_contact=true where id=item.id;
  update aurel_calls.prospects set outcome='Do not contact',next_at=null,last_action='Objection',changed=now() where id=item.id;
  insert into aurel_calls.events(firm,actor,action,detail) values(item.id,op,'Objection','{}');
  return jsonb_build_object('saved',true);
 end if;
 if (arg->>'changed')::timestamptz is distinct from item.changed then raise exception 'Another change was saved. Refresh this record.';end if;
 select gate into why from aurel_calls.gate g where g.id=item.id;
 if why is null or why='Do not contact' then raise exception 'Contact is blocked';end if;
 if action_name='review' and boss then
  msg:=trim(arg->>'reason');
  if length(coalesce(msg,'')) not between 12 and 460 or jsonb_typeof(arg->'ok') is distinct from 'boolean' or
   not coalesce((arg->>'url') ~ '^https://[A-Za-z0-9][A-Za-z0-9.-]+(/[^[:space:]]*)?$' and length(arg->>'url')<=600,false)
   then raise exception 'Add a current HTTPS source and a short reason for this decision';end if;
  update aurel_calls.prospects set review_ok=(arg->>'ok')::boolean,review_reason=msg,
    brief=brief||jsonb_build_object('review_url',arg->>'url','checked_on',(now() at time zone 'Europe/London')::date),
    changed=now() where id=item.id;
  insert into aurel_calls.events(firm,actor,action,detail) values(item.id,op,'Research reviewed',jsonb_build_object('note',msg,'url',arg->>'url','ok',arg->'ok'));
  return jsonb_build_object('saved',true);
 end if;
 if action_name='assign' and boss then
  if arg->>'owner' not in ('Sam','Neil') or arg->>'pool' not in ('Pilot','January','Reserve') then raise exception 'Invalid allocation';end if;
  update aurel_calls.prospects set owner_name=arg->>'owner',pool=arg->>'pool',opener=arg->>'opener',changed=now() where id=item.id;
  insert into aurel_calls.events(firm,actor,action,detail) values(item.id,op,'Assigned',jsonb_build_object('owner',arg->>'owner','pool',arg->>'pool','opener',arg->>'opener'));
  return jsonb_build_object('saved',true);
 end if;
 if action_name='number' then
  if why<>'Clear' or item.owner_name<>op then raise exception 'Number withheld. Check ownership, date, screening and objections.'; end if;
  insert into aurel_calls.events(firm,actor,action,detail) values(item.id,op,'Number checked','{}');
  return jsonb_build_object('number',item.phone);
 end if;
 if action_name<>'record' or action_name is null then raise exception 'Action unavailable';end if;
 act:=arg->>'result';msg:=trim(coalesce(arg->>'note',''));due:=nullif(arg->>'next','')::timestamptz;val:=nullif(arg->>'value','')::numeric(12,2);
 if act is null or act not in ('Note','No answer','Spoke','Callback','No fit','Wrong number','Review booked','Review held','Proposal','Cash received','Closed') or length(msg)>1600 then raise exception 'Check the outcome and notes'; end if;
 if act not in ('Note','No fit','Wrong number','Closed') and (why<>'Clear' or item.owner_name<>op) and
    not (boss and item.touched_at is not null and act in ('Review held','Proposal','Cash received')) then raise exception 'This action requires a released firm and assigned caller';end if;
 if act='Note' and msg='' then raise exception 'Enter a note';end if;
 if act in ('Callback','Review booked') and (due is null or due<=now()) then raise exception 'Choose a future time';end if;
 if act in ('Cash received','Proposal') and (not boss or val is null or val<=0 or val::text='NaN') then raise exception 'A director must enter the amount'; end if;
 if act not in ('Callback','Review booked') then due:=null;end if;
 if act not in ('Cash received','Proposal') then val:=null; end if;
 update aurel_calls.prospects set last_action=act,notes=coalesce(nullif(msg,''),notes),
  next_at=case when act='Note' then next_at else due end,outcome=case when act='Note' then outcome else act end,
  touched_at=case when act in ('Note','No fit','Closed') then touched_at else now() end,
  review_booked=case when act='Review booked' then due else review_booked end,
  review_held=case when act='Review held' then now() else review_held end,
  proposed=case when act='Proposal' then now() else proposed end,proposal_value=case when act='Proposal' then val else proposal_value end,
  paid=case when act='Cash received' then val else paid end,changed=now() where id=item.id;
 insert into aurel_calls.events(firm,actor,action,detail) values(item.id,op,act,jsonb_strip_nulls(jsonb_build_object('next',due,'note',msg,'amount',val)));
 return jsonb_build_object('saved',true);
end $$;
