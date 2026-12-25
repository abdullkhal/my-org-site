-- Private test, entire transaction always rolls back.
begin;
set local search_path=piik,pg_catalog;
set local role piik_runtime;
set local role piik_gate;
select set_config('piik.uid',gen_random_uuid()::text,true);
insert into accounts(id,email,name,purpose,market,alias) values(current_setting('piik.uid')::uuid,current_setting('piik.uid')||'@example.test','Synthetic','Owner','KE',gen_random_uuid());
set local role piik_api;
insert into posts(owner,kind,market,city,title,description) values(me(),'listing','KE','Nairobi','Rollback test','Private');
insert into photos(post,position,data,digest) select id,1,'x'::bytea,'test' from posts where owner=me();
set local role piik_media;
do $$begin
 if not exists(select m.id from media_queue m inner join photos p using(id) where not m.remove and p.digest='test') then raise exception 'Missing upload';end if;
end$$;
set local role piik_api;
delete from posts where owner=me();
set local role piik_media;
do $$begin
 if not exists(select id from media_queue where remove) then raise exception 'Missing deletion';end if;
end$$;
rollback;
