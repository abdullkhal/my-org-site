set local lock_timeout='2s';
do $$
begin
 if exists(select from auth.users) or exists(select from piik.markets where active) then
   raise exception 'Review existing project activity before applying a registration hold';
 end if;
end $$;
-- Temporary hold for this dedicated, empty project while customer processing is prohibited.
create function piik.registration_hold() returns trigger language plpgsql
 security invoker set search_path=pg_catalog,pg_temp as $$
 begin
   raise exception using errcode='P0001',message='PIIK registration is closed';
 end
$$;
revoke all on function piik.registration_hold() from public,anon,authenticated;
create trigger piik_registration_hold before insert on auth.users
 for each row execute function piik.registration_hold();
