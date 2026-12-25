-- Staging accepts only preset values. No customer contact or listing data.
create table piik.staging_mail (
 mailbox text primary key check(mailbox ~ '^[0-9a-f]{64}$'),
 nickname text not null check(nickname in ('Alex','Sam','Noor')),
 topic text not null check(topic in ('Viewing','Costs','Availability')),
 reply text check(length(reply)<=500),
 created timestamptz not null default now()
);
alter table piik.staging_mail enable row level security;
revoke all on piik.staging_mail from public,anon,authenticated,piik_api;
grant select,insert,delete on piik.staging_mail to piik_gate;
create policy staging_gateway on piik.staging_mail to piik_gate using(true) with check(true);
