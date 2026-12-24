set local search_path=piik,pg_catalog;
create view activity with(security_barrier=true) as select
 (select count(*) from leads where customer is not null) leads,
 (select count(*) from leads l where customer is not null and exists(select from messages where lead=l.id and owner<>l.customer)) replies,
 (select count(*) from posts p where live(p) and expires<now()+interval '7 days') stale
where staff();
grant select on activity to piik_api;
revoke delete on checks from piik_api;
create policy only_reviewers on checks as restrictive for update using(staff());
create policy restrict_findings on checks as restrictive for insert with check(decision='pending' and reviewer is null);
create policy report_resolution on reports as restrictive for update using(staff());
