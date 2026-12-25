set local search_path=piik,pg_catalog;
create table private_requests(
 id uuid primary key default gen_random_uuid(),
 market text not null references markets(code), purpose text not null check(purpose in ('Property request','Enquiry')),
 display_name text not null check(length(display_name) between 2 and 70),
 contact text not null check(length(contact) between 6 and 240),
 message text not null check(length(message) between 5 and 950),
 consent_version text not null, received timestamptz not null default now(),
 expires timestamptz not null default now()+interval '30 days'
);
create index private_requests_expiry on private_requests(expires);
alter table private_requests enable row level security;
revoke all on private_requests from public;
grant insert on private_requests to piik_gate;
grant select,delete on private_requests to piik_api;
create policy private_receive on private_requests for insert to piik_gate
 with check(exists(select from markets m where m.code=market and m.active));
create policy private_review on private_requests for select to piik_api using(staff() and expires>now());
create policy private_close on private_requests for delete to piik_api using(staff());
create trigger room_limit before insert on private_requests for each statement execute function room();
create function purge_requests() returns void language sql security definer
 set search_path=pg_catalog,piik,pg_temp as $$
 delete from piik.private_requests where expires<=now()
$$;
revoke all on function purge_requests() from public;
grant execute on function purge_requests() to piik_gate;
