-- Additional leaves keep stable numbers. The original two leaves and discoveries remain intact.
create table hotel_archive.leaves (
 monster hotel_archive.monster not null, n int not null check(n>=3),
 body text not null check(length(body)<=1200), primary key(monster,n)
);
create table hotel_archive.found (
 player uuid references auth.users on delete cascade, monster hotel_archive.monster, n int,
 primary key(player,monster,n), foreign key(monster,n) references hotel_archive.leaves
);
alter table hotel_archive.leaves enable row level security;
alter table hotel_archive.found enable row level security;
revoke all on hotel_archive.leaves,hotel_archive.found from public,anon,authenticated;
grant select on hotel_archive.leaves to anon,authenticated;
grant insert,update(body) on hotel_archive.leaves to authenticated;
grant select,insert on hotel_archive.found to authenticated;
create policy read_pages on hotel_archive.leaves for select using(true);
create policy authors on hotel_archive.leaves for all to authenticated using ((select public.site_is_admin())) with check ((select public.site_is_admin()));
create policy discoveries on hotel_archive.found to authenticated using(player=(select auth.uid())) with check(player=(select auth.uid()));

create function public.hotel_leaves(p_player uuid,p_found jsonb,p_edit jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare editor boolean:=false; m hotel_archive.monster; page int; result jsonb;
begin
 if p_player is distinct from auth.uid() then return null; end if;
 if p_player is not null then
  editor:=public.site_is_admin();
  insert into hotel_archive.found select p_player,l.monster,l.n from hotel_archive.leaves l
   where p_found ? (l.monster||'.'||l.n) on conflict do nothing;
 end if;
 if p_edit is not null then
  if not coalesce(editor,false) then return null; end if;
  m:=p_edit->>'id'; page:=(p_edit->>'n')::int;
  if page=0 then
    perform pg_advisory_xact_lock(hashtext('hotel.page.'||m));
    select coalesce(max(n),2)+1 into page from hotel_archive.leaves where monster=m;
    insert into hotel_archive.leaves values(m,page,p_edit->>'body');
  else
    update hotel_archive.leaves set body=p_edit->>'body' where monster=m and n=page;
    if not found then return null; end if;
  end if;
 end if;
 select jsonb_agg(jsonb_build_array(monster,n,known,case when known or editor then body end) order by n)
 into result from (select l.*,case when p_player is null then p_found ? (l.monster||'.'||l.n)
 else exists(select from hotel_archive.found f where f.player=p_player and f.monster=l.monster and f.n=l.n) end known
 from hotel_archive.leaves l) s;
 return jsonb_build_object('success',true,'pages',coalesce(result,'[]'::jsonb),'saved',page);
end $$;
revoke all on function public.hotel_leaves(uuid,jsonb,jsonb) from public;
grant execute on function public.hotel_leaves(uuid,jsonb,jsonb) to anon,authenticated;
