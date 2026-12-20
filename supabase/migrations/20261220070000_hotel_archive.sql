-- Only the RPCs are in the Data API schema. No initial lore, images or reward data.
create schema hotel_archive;
revoke all on schema hotel_archive from public, anon, authenticated;
grant usage on schema hotel_archive to anon, authenticated;

create domain hotel_archive.monster as text
  check (value in ('rush','ambush','shush','clock','shadow','boss','spider','mimic','hide','queen','dupe','hunter'));

create table hotel_archive.progress (
  player uuid not null references auth.users(id) on delete cascade,
  monster hotel_archive.monster not null,
  bits integer not null check (bits between 1 and 7),
  primary key (player, monster)
);
create table hotel_archive.lore (
  monster hotel_archive.monster primary key,
  part1 text not null check (char_length(part1) <= 1200),
  part2 text not null check (char_length(part2) <= 1200)
);
alter table hotel_archive.progress enable row level security;
alter table hotel_archive.lore enable row level security;
revoke all on hotel_archive.progress, hotel_archive.lore from public, anon, authenticated;
grant select on hotel_archive.lore to anon, authenticated;
grant insert, update (part1, part2) on hotel_archive.lore to authenticated;
grant select, insert, update (bits) on hotel_archive.progress to authenticated;

create policy personal on hotel_archive.progress for all to authenticated
  using (player = (select auth.uid())) with check (player = (select auth.uid()));
create policy read_lore on hotel_archive.lore for select to anon, authenticated using (true);
create policy write_lore on hotel_archive.lore for insert to authenticated
  with check ((select public.site_is_admin()));
create policy edit_lore on hotel_archive.lore for update to authenticated
  using ((select public.site_is_admin())) with check ((select public.site_is_admin()));

-- Match the account that opened the iframe, even if a different tab changed the session.
-- Visitors without auth use a local, device-specific keyring that never enters progress.
create function public.hotel_archive_open(p_player uuid, p_guest jsonb)
returns jsonb language plpgsql stable security invoker set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  is_editor boolean := false;
  flags jsonb := '{}'::jsonb;
  pages jsonb;
begin
  if p_player is distinct from uid then
    return jsonb_build_object('success',false,'message','session');
  end if;
  if uid is null then
    if jsonb_typeof(p_guest)='object' then flags:=p_guest; end if;
  else
    is_editor := public.site_is_admin();
    select coalesce(jsonb_object_agg(monster,bits),'{}'::jsonb) into flags
      from hotel_archive.progress where player=uid;
  end if;
  select coalesce(jsonb_object_agg(monster, jsonb_build_array(
    case when is_editor or (flags->>monster) in ('2','3','6','7') then part1 else '' end,
    case when is_editor or (flags->>monster) in ('4','5','6','7') then part2 else '' end
  )), '{}'::jsonb) into pages from hotel_archive.lore;
  return jsonb_build_object('success',true,'admin',is_editor,'progress',flags,'lore',pages);
end
$$;

-- Replaying an interrupted request or saving on two devices can only add discoveries.
create function public.hotel_archive_find(p_player uuid, p_id text, p_bits integer)
returns jsonb language plpgsql security invoker set search_path = ''
as $$
declare combined integer;
begin
  if p_player is null or p_player is distinct from auth.uid() then
    return jsonb_build_object('success',false,'message','session');
  end if;
  insert into hotel_archive.progress as p(player,monster,bits) values(p_player,p_id,p_bits)
    on conflict (player,monster) do update set bits=p.bits | excluded.bits
    returning bits into combined;
  return jsonb_build_object('success',true,'bits',combined);
end
$$;

create function public.hotel_archive_save(p_player uuid, p_id text, p_part1 text, p_part2 text)
returns jsonb language plpgsql security invoker set search_path = ''
as $$
begin
  if p_player is null or p_player is distinct from auth.uid() or not public.site_is_admin() then
    return jsonb_build_object('success',false,'message','forbidden');
  end if;
  insert into hotel_archive.lore(monster,part1,part2) values(p_id,p_part1,p_part2)
    on conflict (monster) do update set part1=excluded.part1,part2=excluded.part2;
  return jsonb_build_object('success',true);
end
$$;
revoke execute on function public.hotel_archive_open(uuid,jsonb),
  public.hotel_archive_find(uuid,text,integer), public.hotel_archive_save(uuid,text,text,text)
  from public, anon, authenticated;
grant execute on function public.hotel_archive_open(uuid,jsonb) to anon,authenticated;
grant execute on function public.hotel_archive_find(uuid,text,integer),
  public.hotel_archive_save(uuid,text,text,text) to authenticated;
