begin;
create table if not exists public.transfer_revision (id int primary key check(id=1), revision bigint not null default 0, settings jsonb not null default '{}');
insert into public.transfer_revision(id) values(1) on conflict do nothing;
create table if not exists public.transfer_accounts (id text primary key, payload jsonb not null);
create table if not exists public.transfer_bookings (id text primary key, payload jsonb not null);
create table if not exists public.transfer_tickets (id text primary key, payload jsonb not null);
create table if not exists public.transfer_events (seq bigint generated always as identity primary key, payload jsonb not null);
create index if not exists aw_book_owner on public.transfer_bookings((payload->>'owner'));
create index if not exists aw_book_supplier on public.transfer_bookings((payload->>'supplier'));
create index if not exists aw_book_driver on public.transfer_bookings((payload->>'driver'));
create index if not exists aw_book_status on public.transfer_bookings((payload->>'status'));
create table if not exists public.transfer_api_usage (user_id uuid not null, bucket timestamptz not null, calls integer not null default 0, primary key(user_id,bucket));
do $$ declare n text; begin
foreach n in array array['transfer_revision','transfer_accounts','transfer_bookings','transfer_tickets','transfer_events','transfer_api_usage'] loop
execute format('alter table public.%I enable row level security',n);
execute format('revoke all on public.%I from anon, authenticated',n);
end loop;
end $$;
create or replace function public.transfer_read() returns jsonb language sql security definer set search_path='' as $$
select jsonb_build_object('revision',revision,'payload',settings||jsonb_build_object(
 'people',coalesce((select jsonb_agg(payload order by id) from public.transfer_accounts),'[]'),
 'rides',coalesce((select jsonb_agg(payload order by (payload->>'created')::bigint desc,id) from public.transfer_bookings),'[]'),
 'tickets',coalesce((select jsonb_agg(payload order by id) from public.transfer_tickets),'[]'),
 'log',coalesce((select jsonb_agg(payload order by seq desc) from public.transfer_events),'[]')
 )) from public.transfer_revision where id=1
$$;
create or replace function public.transfer_commit(p_revision bigint,p_state jsonb) returns boolean language plpgsql security definer set search_path='' as $$
declare new_event jsonb; old_len int;
begin
update public.transfer_revision set revision=revision+1,settings=p_state-array['people','rides','tickets','log'] where id=1 and revision=p_revision;
if not found then return false; end if;
insert into public.transfer_accounts(id,payload) select x->>'id',x from jsonb_array_elements(p_state->'people') x on conflict(id) do update set payload=excluded.payload where public.transfer_accounts.payload is distinct from excluded.payload;
insert into public.transfer_bookings(id,payload) select x->>'id',x from jsonb_array_elements(p_state->'rides') x on conflict(id) do update set payload=excluded.payload where public.transfer_bookings.payload is distinct from excluded.payload;
insert into public.transfer_tickets(id,payload) select x->>'id',x from jsonb_array_elements(p_state->'tickets') x on conflict(id) do update set payload=excluded.payload where public.transfer_tickets.payload is distinct from excluded.payload;
select count(*) into old_len from public.transfer_events;
for new_event in select x from jsonb_array_elements(p_state->'log') with ordinality t(x,ord) where ord <= jsonb_array_length(p_state->'log')-old_len order by ord desc loop
 insert into public.transfer_events(payload) values(new_event);
end loop;
return true;
end $$;
create or replace function public.transfer_api_quota(p_user uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare n integer; begin
insert into public.transfer_api_usage(user_id,bucket,calls) values(p_user,date_trunc('hour',now()),1) on conflict(user_id,bucket) do update set calls=public.transfer_api_usage.calls+1 returning calls into n;
return n<=80;
end $$;
revoke all on function public.transfer_read() from public,anon,authenticated;
revoke all on function public.transfer_commit(bigint,jsonb) from public,anon,authenticated;
revoke all on function public.transfer_api_quota(uuid) from public,anon,authenticated;
grant execute on function public.transfer_read(), public.transfer_commit(bigint,jsonb),public.transfer_api_quota(uuid) to service_role;
do $$ declare old_state jsonb; begin
if to_regclass('public.transfer_state') is not null and not exists(select 1 from public.transfer_accounts) then
execute 'select payload from public.transfer_state where id=1' into old_state;
if old_state ? 'people' then perform public.transfer_commit(0,old_state); end if;
end if;
end $$;
commit;
-- Supabase pg_cron must be enabled
create extension if not exists pg_cron;
select cron.schedule('expire-aeroway-v2','* * * * *',$$
do $job$ begin
perform 1 from public.transfer_revision where id=1 for update;
update public.transfer_bookings set payload=payload||'{"status":"Cancelled"}'::jsonb
where payload->>'status'='Unpaid' and not (payload ? 'session') and (payload->>'created')::bigint<=extract(epoch from now()-interval '24 hours')*1000;
if found then update public.transfer_revision set revision=revision+1 where id=1;end if;
delete from public.transfer_api_usage where bucket<now()-interval '2 days';
end $job$;
$$);
