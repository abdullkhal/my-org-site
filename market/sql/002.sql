alter table piik.accounts add column alias uuid not null unique;
create index on piik.posts(parent);
create index on piik.work(lead);
