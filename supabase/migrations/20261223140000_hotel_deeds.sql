-- Marks behind the "Progress" tab of the hotel archive. No rewards depend on them.
create table hotel_archive.deeds (
  player uuid not null references auth.users(id) on delete cascade,
  mark text not null check (mark ~ '^[a-z][a-z0-9_]{0,23}$'),
  val integer not null default 1 check (val between 1 and 1000000),
  got_at timestamptz not null default now(),
  primary key (player, mark)
);
alter table hotel_archive.deeds enable row level security;
revoke all on hotel_archive.deeds from public, anon, authenticated;
grant select, insert, update (val) on hotel_archive.deeds to authenticated;
create policy personal on hotel_archive.deeds for all to authenticated
  using (player = (select auth.uid())) with check (player = (select auth.uid()));

-- Repeats are harmless: a mark keeps its first date, the best room can only grow.
create function public.hotel_deeds(p_player uuid, p_marks text[] default '{}', p_best integer default 0)
returns jsonb language plpgsql security invoker set search_path = ''
as $$
declare marks jsonb; deepest integer;
begin
  if p_player is null or p_player is distinct from auth.uid() then
    return jsonb_build_object('success', false, 'message', 'session');
  end if;
  if coalesce(cardinality(p_marks), 0) > 64 then
    return jsonb_build_object('success', false, 'message', 'invalid');
  end if;
  if (select count(*) from hotel_archive.deeds d where d.player = p_player) < 96 then
    insert into hotel_archive.deeds(player, mark)
      select distinct p_player, m from unnest(p_marks) m
      where m ~ '^[a-z][a-z0-9_]{0,23}$' and m <> 'best'
      on conflict do nothing;
  end if;
  if p_best between 1 and 1000000 then
    insert into hotel_archive.deeds as d(player, mark, val) values (p_player, 'best', p_best)
      on conflict (player, mark) do update set val = excluded.val where d.val < excluded.val;
  end if;
  select coalesce(jsonb_object_agg(d.mark, floor(extract(epoch from d.got_at) * 1000)::bigint)
           filter (where d.mark <> 'best'), '{}'::jsonb),
         coalesce(max(d.val) filter (where d.mark = 'best'), 0)
    into marks, deepest from hotel_archive.deeds d where d.player = p_player;
  return jsonb_build_object('success', true, 'marks', marks, 'best', deepest);
end
$$;
revoke all on function public.hotel_deeds(uuid, text[], integer) from public, anon, authenticated;
grant execute on function public.hotel_deeds(uuid, text[], integer) to authenticated;
