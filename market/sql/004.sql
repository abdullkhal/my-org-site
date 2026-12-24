set local search_path=piik,pg_catalog;
create function maintain() returns integer language plpgsql security definer set search_path=piik,pg_catalog as $$
declare n integer:=0; begin
 if not pg_try_advisory_xact_lock(44039) or exists(select from jobs where name='cleanup' and created>now()-interval '15 minutes' and state='ok') then return 0; end if;
 begin
  update posts set status='expired' where id in (select id from posts where status='published' and expires<=now() limit 100 for update skip locked);
  get diagnostics n=row_count;
  update sources set available=false where id in(select id from sources where expires<current_date and available limit 100);
  delete from leads where id in (select id from leads where expires<now() limit 100);
  delete from sessions where hash in(select hash from sessions where expires<now() limit 500);
  delete from challenges where hash in(select hash from challenges where expires<now() limit 100);
  delete from invites where code in(select code from invites where expires<now() limit 100);
  delete from idempotency where ctid in(select ctid from idempotency where created<now()-interval '48 hours' limit 500);
  delete from jobs where id in(select id from jobs where created<now()-interval '30 days' limit 100);
  delete from photos where id in(select f.id from photos f join posts p on p.id=f.post where p.status='archived' and p.updated<now()-interval '90 days' limit 100);
  insert into jobs(name,state,affected) values ('cleanup','ok',n);
 exception when others then
  insert into jobs(name,state,affected) values('cleanup','failed',0);return -1;
 end;
 return n;
end $$;
revoke all on function maintain() from public;
grant execute on function maintain() to piik_gate;

-- A revoked member cannot retain access through a personally authored team note.
create policy redact_revoked on messages as restrictive for select using(exists(select from leads where id=lead));
create index on jobs(created desc);
create index on posts(expires) where status='published';
create index on leads(expires) where expires is not null;
-- Track delivery inside the existing private inbox without email or external tracking.
alter table leads add column agent_seen timestamptz;
alter table leads add column customer_seen timestamptz;
alter table leads add column last_sender uuid references accounts on delete set null;
alter table posts add column reviewed boolean not null default false;
create table piik.limits(key text primary key, hits int not null, until_at timestamptz);
alter table limits enable row level security;
create function throttle(k text,maximum int,seconds int) returns boolean language plpgsql security definer set search_path=piik,pg_catalog as $$
declare n integer; begin
 insert into limits as b values(k,1,now()+make_interval(secs=>seconds)) on conflict(key) do update set hits=case when b.until_at<now() then 1 else b.hits+1 end,until_at=case when b.until_at<now() then excluded.until_at else b.until_at end returning hits into n;
 if random()<0.03 then delete from limits where key in(select key from limits where until_at<now() limit 100);end if;
 return n<=maximum;
end $$;
revoke all on function throttle(text,int,int) from public;
grant execute on function throttle(text,int,int) to piik_gate;
