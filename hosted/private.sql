-- Dedicated piik-platform project only. App browser roles get no direct API.
revoke all on schema piik from anon,authenticated;
revoke all on all tables in schema piik from anon,authenticated;
revoke all on all functions in schema piik from anon,authenticated;
alter function piik.me() set search_path = pg_catalog,piik,pg_temp;
alter function piik.staff() set search_path = pg_catalog,piik,pg_temp;
alter function piik.controls(uuid,uuid) set search_path = pg_catalog,piik,pg_temp;
revoke execute on function public.rls_auto_enable() from public,anon,authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('piik-photos','piik-photos',false,350000,array['image/webp']);
create policy piik_no_direct_objects on storage.objects as restrictive for all to anon,authenticated
using(bucket_id <> 'piik-photos') with check(bucket_id <> 'piik-photos');
-- Immutable photo IDs. Deletion tombstones survive cascades and aborted uploads.
create table piik.media_queue(
 id uuid primary key, remove boolean not null, due timestamptz not null default now(),
 attempts integer not null default 0, updated timestamptz not null default now()
);
alter table piik.media_queue enable row level security;
create function piik.enqueue_media() returns trigger language plpgsql security definer
set search_path=pg_catalog,piik,pg_temp as $$
begin
 insert into piik.media_queue(id,remove) values(coalesce(new.id,old.id),tg_op='DELETE')
 on conflict(id) do update set remove=excluded.remove,attempts=0,due=now(),updated=now();
 return null;
end $$;
revoke all on function piik.enqueue_media() from public;
create trigger queue_media after insert or delete on piik.photos for each row execute function piik.enqueue_media();
insert into piik.media_queue(id,remove) select id,false from piik.photos;
create role piik_media nologin;
grant piik_media to piik_runtime;
grant usage on schema piik to piik_media;
grant select,delete,update on piik.media_queue to piik_media;
create policy media_sync on piik.media_queue for all to piik_media using (true) with check (true);
grant select(id,data,digest) on piik.photos to piik_media;
create policy media_read on piik.photos for select to piik_media using (true);
alter policy media on piik.photos to piik_api;
alter policy manage_media on piik.photos to piik_api;
