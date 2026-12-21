-- Existing records remain intact. No partner emails or lead lists belong in source control.
create schema aurel_calls;
revoke all on schema aurel_calls from public, anon, authenticated;
grant usage on schema aurel_calls to authenticated;
create table aurel_calls.operators (
 email text primary key check (email=lower(email)), operator text unique not null check(operator in ('Sam','Neil')),
 active boolean not null default true
);
create table aurel_calls.intake (
 reg text primary key check(reg ~ '^[A-Z0-9]{8}$'), item jsonb not null check (item->>'number'=reg)
);
create table aurel_calls.prospects (
 id uuid primary key references public.aurel_companies(id), reg text unique not null, phone text not null unique check(phone ~ '^0[1238][0-9]{9}$'),
 priority int unique not null check(priority>0), pool text not null check(pool in ('Pilot','January','Reserve')),
 owner_name text not null check(owner_name in ('Sam','Neil')), opener text not null check(opener in ('Time','Billing','Open')),
 brief jsonb not null, review_ok boolean not null default false, review_reason text,
 last_action text, notes text, next_at timestamptz, outcome text, review_booked timestamptz, review_held timestamptz,
 proposed timestamptz, proposal_value numeric(12,2), paid numeric(12,2) not null default 0 check(paid>=0),
 changed timestamptz not null default now(), touched_at timestamptz
);
create table aurel_calls.objections(
 phone text primary key, reg text not null unique, noted timestamptz not null default now(), by_operator text not null
);
create table aurel_calls.screenings(
 id bigint generated always as identity primary key, phone text not null references aurel_calls.prospects(phone),
 register_date date not null, checked timestamptz not null default now(), tps boolean not null, ctps boolean not null,
 provider text not null, evidence text not null, by_operator text not null
);
create index screenings_lookup on aurel_calls.screenings(phone,register_date desc,id desc);
create table aurel_calls.events(
 id bigint generated always as identity primary key, firm uuid not null references aurel_calls.prospects(id),
 actor text not null, action text not null, detail jsonb not null, at_time timestamptz not null default now()
);
create index call_history on aurel_calls.events(firm,at_time desc);
alter table aurel_calls.operators enable row level security;
alter table aurel_calls.intake enable row level security;
alter table aurel_calls.prospects enable row level security;
alter table aurel_calls.screenings enable row level security;
alter table aurel_calls.events enable row level security;
alter table aurel_calls.objections enable row level security;
revoke all on all tables in schema aurel_calls from public,anon,authenticated;
revoke all on all sequences in schema aurel_calls from public,anon,authenticated;

-- The restricted caller is never added to the general CRM membership table.
create function aurel_calls.actor() returns text language sql stable security definer set search_path='' as $$
 select o.operator from aurel_calls.operators o join auth.users u on lower(u.email)=o.email
 where u.id=auth.uid() and u.email_confirmed_at is not null and u.deleted_at is null and o.active
 and (u.banned_until is null or u.banned_until<=now()) and (o.operator='Neil' or public.aurel_is_admin())
$$;
create view aurel_calls.gate with (security_invoker=true) as
with today as (select (now() at time zone 'Europe/London')::date as uk),
denied as (
 select distinct lower(split_part(email,'@',2)) as site from public.aurel_suppressions
), blocked as (
 select distinct '0'||regexp_replace(regexp_replace(k.phone,'[^0-9]','','g'),'^(0044|44)?0?','') as phone
 from public.aurel_contacts k join public.aurel_companies c on k.company_id=c.id
 where c.do_not_contact and k.phone is not null
)
select p.*, c.legal_name, sc.register_date, sc.checked,sc.tps,sc.ctps,sc.evidence,sc.provider,
 case
 when c.do_not_contact is distinct from false or ob.phone is not null or bl.phone is not null or dd.site is not null or c.status='disqualified' then 'Do not contact'
 when c.company_number is distinct from p.reg or lower(c.group_domain) is distinct from p.brief->>'host' or c.website is distinct from p.brief->>'website' then 'Identity changed'
 when p.outcome in ('No fit','Wrong number','Closed') then 'Closed'
 when not p.review_ok then 'Research hold'
 when sc.tps or sc.ctps then 'Register match'
 when sc.tps is null or sc.ctps is null then 'Unscreened'
 when sc.register_date>today.uk or date(sc.checked at time zone 'Europe/London')<sc.register_date or today.uk>=sc.register_date+28 then 'Recheck'
 when p.pool='Reserve' then 'Reserve'
 when today.uk<case when p.reg like 'SC%' or lower(p.brief->>'nation')='scotland' then date '2027-01-05' else date '2027-01-04' end then 'Launch hold'
 else 'Clear' end as gate
from aurel_calls.prospects p join public.aurel_companies c on c.id=p.id cross join today
left join aurel_calls.objections ob on ob.phone=p.phone or ob.reg=p.reg
left join denied dd on dd.site=lower(c.group_domain) left join blocked bl on bl.phone=p.phone
left join lateral (select * from aurel_calls.screenings s where s.phone=p.phone order by s.register_date desc,s.id desc limit 1) sc on true;
revoke all on aurel_calls.gate from public,anon,authenticated;

create function aurel_calls.work(action_name text, arg jsonb) returns jsonb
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
revoke all on all functions in schema aurel_calls from public,anon,authenticated;
grant execute on function aurel_calls.work(text,jsonb) to authenticated;
create function public.aurel_trade_work(action_name text, arg jsonb default '{}'::jsonb) returns jsonb
language sql security invoker set search_path='' as $$select aurel_calls.work(action_name,arg)$$;
revoke all on function public.aurel_trade_work(text,jsonb) from public,anon,authenticated;
grant execute on function public.aurel_trade_work(text,jsonb) to authenticated;
update public.aurel_settings set value=value||'{"sector":"trades","country":"United Kingdom","enabled":false,"target_per_workday":15}'::jsonb,updated_at=now() where key='discovery';
