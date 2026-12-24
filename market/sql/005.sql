set local search_path=piik,pg_catalog;
-- Keep agency assets with the workspace when a contributor leaves.
create function retain_agency() returns trigger language plpgsql security definer set search_path=piik,pg_catalog as $$
declare manager uuid;
begin
 select owner into manager from organisations where id=old.org;
 if manager is not null and manager<>old.member then
  update posts set owner=manager where owner=old.member and org=old.org;
  update leads set owner=manager where owner=old.member and org=old.org;
  update leads set assignee=null where assignee=old.member and org=old.org;
 end if;
 return old;
end $$;
create trigger retain_agency_content before delete on memberships for each row execute function retain_agency();
revoke all on function retain_agency() from public;
create function quota_status() returns table(mb numeric, accounts_used bigint, posts_today bigint)
language sql stable security definer set search_path=piik,pg_catalog as $$
 select round(pg_database_size(current_database())/1000000.0,1), (select count(*) from accounts), (select count(*) from posts where created>=current_date) where staff() $$;
revoke all on function quota_status() from public;
grant execute on function quota_status() to piik_api;
-- Refuse resource growth before the reviewed 500 MB project ceiling.
create function room() returns trigger language plpgsql security definer set search_path=piik,pg_catalog as $$
begin
 if pg_database_size(current_database())>=390000000 then raise exception 'Capacity' using errcode='P0001';end if;
 return new;
end $$;
revoke all on function room() from public;
do $$ declare t text;begin
 foreach t in array array['accounts','posts','leads','messages','work','photos','saved','sources','organisations','checks','invites'] loop
 execute format('create trigger room_limit before insert on %I for each statement execute function room()',t);
 end loop;
end $$;
alter table posts add constraint paired_price check((price is null and period is null and currency is null) or (price is not null and currency is not null and period in ('Once','Monthly','Weekly','Yearly')));
alter table posts add constraint has_market_currency check(currency is null or currency='USD' or currency=case market when 'KE' then 'KES' when 'SO' then 'SOS' when 'ET' then 'ETB' end);
create index on leads(post);
create index on checks(post,revision);
