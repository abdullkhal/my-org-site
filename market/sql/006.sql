set local search_path=piik,pg_catalog;
-- No guest table grants. Only a live post can choose the destination.
create function guest_lead(target uuid,display_name text,contact text,note text)
returns boolean language plpgsql security definer set search_path=pg_catalog,piik,pg_temp as $$
declare p piik.posts; ticket uuid;
begin
 select * into p from piik.posts a where a.id=target and a.kind in ('profile','listing') and piik.live(a) for share;
 if not found or p.owner is null then return false; end if;
 if length(display_name) not between 2 and 70 or length(contact) not between 6 and 240 or length(note) not between 5 and 600 then return false; end if;
 insert into piik.leads(post,owner,org,label,source,preference,expires)
 values(p.id,p.owner,p.org,display_name,'Guest · contact unverified',contact,now()+interval '30 days') returning id into ticket;
 insert into piik.work(lead,owner,kind,body) values(ticket,p.owner,'Note',note);
 return true;
end $$;
revoke all on function guest_lead(uuid,text,text,text) from public;
grant execute on function guest_lead(uuid,text,text,text) to piik_gate;
