create schema piik;
set local search_path=piik,pg_catalog;
revoke all on schema piik from public;
create table markets(code text primary key, name text not null, currency text not null, active boolean default false, community boolean default false);
insert into markets(code,name,currency) values ('KE','Kenya','KES'),('ET','Ethiopia','ETB'),('SO','Somalia','SOS');
create table locations(market text references markets,city text,aliases text[],primary key(market,city));
insert into locations values ('KE','Nairobi','{NBO}'),('KE','Mombasa','{Mombasa}'),('KE','Kisumu','{}'),('KE','Nakuru','{}'),('KE','Eldoret','{}'),('ET','Addis Ababa','{"Addis Abeba",Addis,አዲስ አበባ}'),('ET','Dire Dawa','{}'),('ET','Hawassa','{Awasa}'),('SO','Mogadishu','{Muqdisho,Mogadiscio}'),('SO','Kismayo','{Kismaayo}'),('SO','Baidoa','{Baydhabo}');
create table accounts(id uuid primary key,email text unique not null, name text not null, purpose text not null, market text references markets not null, contact_at timestamptz, suspended boolean default false, mfa text, last_step bigint default 0, marketing boolean default false, created timestamptz default now());
create table consent(owner uuid references accounts on delete cascade,version text,terms boolean not null,privacy boolean not null,marketing boolean,created timestamptz default now());
create table sessions(hash text primary key,owner uuid references accounts on delete cascade,mfa boolean,expires timestamptz not null);
create index on sessions(owner);
create table challenges(owner uuid references accounts on delete cascade,kind text,hash text unique,expires timestamptz,session text,primary key(owner,kind));
create table organisations(id uuid primary key default gen_random_uuid(),name text not null,owner uuid references accounts on delete restrict);
create table memberships(org uuid references organisations on delete cascade,member uuid references accounts on delete cascade,role text check(role in ('manager','member')),primary key(org,member));
create table invites(org uuid references organisations on delete cascade,email text,code text unique,expires timestamptz,role text,primary key(org,email));
create table entitlements(key text primary key,cap int not null check(cap>=0));
insert into entitlements values ('listings',5),('photos',5),('bytes',180000000),('days',30),('posts',20),('accounts',1000);
create table sources(id uuid primary key default gen_random_uuid(),batch uuid, publisher text, url text unique not null,ref text, market text references markets,rights text,evidence text,observed date,checked date,expires date,available boolean,duplicate_key text unique,unique(publisher,ref));
create table posts(
 id uuid primary key default gen_random_uuid(), owner uuid references accounts on delete cascade,org uuid references organisations on delete cascade,
 kind text not null check(kind in ('listing','profile','request','question','comment','external')),
 parent uuid references posts on delete cascade,source uuid unique references sources on delete cascade,
 market text not null references markets,city text not null, category text,deal text,
 title text not null,description text not null,price numeric(16,2) check(price>=0),currency text check(currency in ('KES','USD','SOS','ETB')),period text,
 details jsonb not null default '{}',slug text unique,status text not null default 'draft' check(status in ('draft','pending','published','paused','sold','let','expired','archived','rejected','removed')),
 confirmed timestamptz,published timestamptz,expires timestamptz,updated timestamptz default now(),created timestamptz default now(),revision int not null default 1,
 check((kind='external' and source is not null and owner is null) or (kind!='external' and source is null and owner is not null)));
create index on posts(market,kind,status,published desc);create index on posts(owner);create index on posts(org);
create index on posts using gin(to_tsvector('simple',title||' '||description||' '||city));
create table photos(id uuid primary key default gen_random_uuid(),post uuid not null references posts on delete cascade,position int,data bytea not null check(octet_length(data)<=350000),digest text,unique(post,digest));
create index on photos(post);
create table checks(id uuid primary key default gen_random_uuid(),post uuid references posts on delete cascade,scope text,issuer text,reference text,decision text default 'pending',reason text,reviewer uuid references accounts on delete set null,decided timestamptz,expires date,revision int, unique(post,scope,revision));
create table saved(id uuid primary key default gen_random_uuid(),owner uuid references accounts on delete cascade,post uuid references posts on delete cascade,search text,unique(owner,post),unique(owner,search));
create table leads(id uuid primary key default gen_random_uuid(),post uuid references posts on delete cascade,owner uuid references accounts on delete cascade not null,org uuid references organisations on delete cascade,customer uuid references accounts on delete cascade,offer uuid references posts on delete cascade,stage text default 'New',choice text default 'Open',label text,source text,preference text,assignee uuid references accounts on delete set null,updated timestamptz default now(),expires timestamptz,unique(post,customer,owner,offer));
create unique index one_enquiry on leads(post,customer) where offer is null;
create index on leads(owner);create index on leads(customer);create index on leads(org);
create table messages(id uuid primary key default gen_random_uuid(),lead uuid references leads on delete cascade,owner uuid references accounts on delete cascade,body text not null,created timestamptz default now());
create index on messages(lead);
create table work(id uuid primary key default gen_random_uuid(),lead uuid references leads on delete cascade,owner uuid references accounts on delete cascade,kind text,body text,due timestamptz,done boolean default false,created timestamptz default now());
create table preferences(owner uuid primary key references accounts on delete cascade,colour text,brand text,contact text,template text);
create table blocks(owner uuid references accounts on delete cascade,target uuid references accounts on delete cascade,primary key(owner,target));
create table reports(id uuid primary key default gen_random_uuid(),owner uuid references accounts on delete set null,post uuid references posts on delete set null,kind text,detail text,state text default 'Open',reason text,created timestamptz default now());
create table audit(id bigint generated always as identity,actor uuid,action text,subject uuid,reason text,created timestamptz default now());
create table jobs(id uuid primary key default gen_random_uuid(),name text,state text,created timestamptz default now(),affected int);
create table observations(source uuid references sources on delete cascade,observed timestamptz default now(),outcome text);
create table idempotency(owner uuid references accounts on delete cascade,key uuid,created timestamptz default now(),primary key(owner,key));
create function me() returns uuid language sql stable as $$ select nullif(current_setting('piik.uid',true),'')::uuid $$;
create function staff() returns boolean language sql stable as $$ select coalesce(current_setting('piik.staff',true)='yes',false) $$;
create function team(g uuid,manage boolean default false) returns boolean language sql stable security definer set search_path=piik,pg_catalog as $$
 select exists(select from organisations where id=g and owner=me()) or exists(select from memberships where org=g and member=me() and (not manage or role='manager')) $$;
create function controls(u uuid,g uuid) returns boolean language sql stable as $$ select case when g is null then u=me() else team(g) end $$;
create function live(p posts) returns boolean language sql stable security definer set search_path=piik,pg_catalog as $$
 select p.status='published' and p.expires>now() and (p.source is null or exists(select from sources where id=p.source and available and expires>=current_date)) and
 (p.owner is null or exists(select from accounts where id=p.owner and not suspended and contact_at is not null)) and
 (p.parent is null or exists(select from posts where id=p.parent and status='published' and expires>now() and parent is null and exists(select from accounts where id=posts.owner and not suspended))) and
 exists(select from markets where code=p.market and active and (p.kind not in ('question','comment') or community)) $$;
create function blocked(u uuid) returns boolean language sql stable security definer set search_path=piik,pg_catalog as $$select exists(select from blocks where (owner=me() and target=u) or (owner=u and target=me()))$$;
create function contacts(g uuid) returns table(uid uuid,display text) language sql stable security definer set search_path=piik,pg_catalog as $$
 select id,name from accounts where team(g) and (id in (select member from memberships where org=g) or id in(select owner from organisations where id=g)) $$;
create function enforce_cap() returns trigger language plpgsql security definer set search_path=piik,pg_catalog as $$
declare n integer; lim integer; begin
 perform pg_advisory_xact_lock(122999);
 if tg_table_name='photos' then
   if (select count(*) from photos where post=new.post)>=(select cap from entitlements where key='photos') or
   (select coalesce(sum(octet_length(data)),0) from photos)+octet_length(new.data)>(select cap from entitlements where key='bytes') then raise exception 'Capacity' using errcode='P0001';end if;
 elsif tg_table_name='accounts' then
   if (select count(*) from accounts)>=(select cap from entitlements where key='accounts') then raise exception 'Capacity' using errcode='P0001';end if;
 elsif new.kind!='external' and new.status in ('draft','pending','published','paused') then
   select cap into lim from entitlements where key=case when new.kind='listing' then 'listings' else 'posts' end;
   select count(*) into n from posts where id!=new.id and kind=new.kind and status in ('draft','pending','published','paused') and
      (case when new.org is null then owner=new.owner and org is null else org=new.org end);
   if n>=lim then raise exception 'Capacity' using errcode='P0001';end if;
 end if; return new; end $$;
create trigger photo_limit before insert on photos for each row execute function enforce_cap();
create trigger account_limit before insert on accounts for each row execute function enforce_cap();
create trigger listing_limit before insert or update of status on posts for each row execute function enforce_cap();

do $$ declare t text; begin
for t in select tablename from pg_tables where schemaname='piik' loop
 execute format('alter table piik.%I enable row level security',t);
end loop;end $$;
grant usage on schema piik to piik_api,piik_gate;
grant select on markets,locations,entitlements to piik_api,piik_gate;
grant select,insert,update,delete on accounts,sessions,challenges,consent,invites,memberships,organisations to piik_gate;
grant select,insert,update,delete on posts,photos,checks,saved,leads,messages,work,preferences,blocks,reports,sources,observations,idempotency to piik_api;
grant select on organisations,memberships,jobs,audit to piik_api;
grant insert on audit to piik_api,piik_gate;
create policy account_gate on accounts to piik_gate using(true);
create policy session_gate on sessions to piik_gate using(true);
create policy challenge_gate on challenges to piik_gate using(true);
create policy consent_gate on consent to piik_gate using(true);
create policy invitations on invites to piik_gate using(true);
create policy members_gate on memberships to piik_gate using(true);
create policy org_gate on organisations to piik_gate using(true);
create policy counters on entitlements for select using(true);
create policy geo on locations for select using(true);
create policy countries on markets for select using(true);
create policy members on memberships for select to piik_api using(team(org));
create policy orgs on organisations for select to piik_api using(team(id));
create policy public_posts on posts for select using(live(posts) and not blocked(owner));
create policy own_posts on posts using(controls(owner,org) or staff()) with check(controls(owner,org) or staff());
create policy media on photos for select using(exists(select from posts where id=post));
create policy manage_media on photos using(exists(select from posts where id=post and controls(owner,org) and status='draft'));
create policy evidence on checks using(staff() or exists(select from posts where id=post and controls(owner,org)));
create view check_results with(security_barrier=true) as select post,scope,issuer,decision,decided,checks.expires from checks join posts p on p.id=post and p.revision=checks.revision where live(p) and checks.expires>=current_date and decision='Checked';
create view references_public with(security_barrier=true) as select p.id,url,publisher,observed from sources join posts p on p.source=sources.id where live(p);
grant select on check_results,references_public to piik_api;
create policy saves on saved using(owner=me());
create policy settings on preferences using(owner=me());
create policy blocked_users on blocks using(owner=me());
create policy receipts on idempotency using(owner=me());
create policy crm on leads using(controls(owner,org) or customer=me());
create policy messages_policy on messages for select using(exists(select from leads where id=lead));
create policy send_message on messages for insert with check(owner=me() and exists(select from leads where id=lead));
create policy notes on work using((lead is null and owner=me()) or exists(select from leads where id=lead and controls(owner,org)));
create policy report_policy on reports using(owner=me() or staff());
create policy rights on sources using(staff());
create policy source_history on observations using(staff());
create policy digest on jobs for select using(staff());
create policy history on audit for select using(staff());
create policy audit_write on audit for insert with check(true);
revoke execute on all functions in schema piik from public;
grant execute on all functions in schema piik to piik_api;

