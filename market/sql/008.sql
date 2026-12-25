-- Deny reads of expired lead details and linked messages/notes even between jobs.
create policy lead_retention on piik.leads as restrictive for select to piik_api
 using(expires is null or expires>now());

-- Can only remove records whose retention window has already ended.
create function piik.expire_contacts() returns void language sql security definer
 set search_path=pg_catalog,piik,pg_temp as $$
 select piik.purge_requests();
 delete from piik.leads where expires<=now();
 delete from piik.limits where until_at<=now();
$$;
revoke all on function piik.expire_contacts() from public;
grant execute on function piik.expire_contacts() to piik_gate;
