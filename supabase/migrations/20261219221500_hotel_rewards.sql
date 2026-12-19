-- Hotel rewards are settled on progress, never by a timer.
-- Existing four-star runs retain their legacy claim IDs. New runs have an
-- empty legacy array, so doors_star_claim cannot also pay for these events.
alter table public.doors_runs
  add column game_id uuid,
  add column cleared integer not null default 0,
  add column active_ms integer not null default 0,
  add column earned_gold integer not null default 0,
  add column earned_blue integer not null default 0;

create index doors_runs_latest on public.doors_runs(user_id,created_at desc);

create or replace function public.doors_run_start(p_game_id uuid default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare
  uid uuid:=auth.uid(); rid uuid; g boolean; adm boolean;
begin
  if uid is null then return jsonb_build_object('success',false,'message','need_login'); end if;
  select games.league='gold', coalesce(p.role='admin',false) into g,adm
    from public.games join public.profiles p on p.id=uid
    where games.id=p_game_id and games.status='approved' and games.code->>'type'='doors2d'
      and (games.code->>'restrictRole' is null or p.role=games.code->>'restrictRole')
      and (games.code->>'restrictUsername' is null or p.username=games.code->>'restrictUsername');
  if not found then return jsonb_build_object('success',false,'message','unavailable'); end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text,735));
  delete from public.doors_runs where user_id=uid and created_at<now()-interval '1 day';
  insert into public.doors_runs(user_id,stars,gold,game_id,created_at)
    values(uid,'[]'::jsonb,g,p_game_id,clock_timestamp()) returning id into rid;
  return jsonb_build_object('success',true,'run',rid,'stars','[]'::jsonb,'gold',g,
    'is_admin',adm,'hotelRewards',true);
end $$;

-- Relative to one hour of fishing, before boosts. Exploration and streaks
-- add to the time component. Speed and backtracking cannot exceed 112%.
create function public.doors_effort_ms(ms integer, doors integer, finds integer)
returns bigint language sql immutable strict parallel safe set search_path=pg_catalog as $$
  -- Smooth diminishing returns keep a fifth door or a find valuable
  -- even for a runner who clears rooms very quickly.
  with progress as (
    select doors*1000 + (doors/5)*2000 + (doors/25)*5000
      + (doors/50)*10000 + finds*2500 as points
  )
  select ms::bigint*88/100 + ms::bigint*24*points/greatest(1,100::bigint*points+12::bigint*ms)
    from progress
$$;
revoke all on function public.doors_effort_ms(integer,integer,integer) from public,anon,authenticated;

create function public.doors_collect(p_run uuid,p_doors integer,p_pickup integer,p_active_ms integer)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare
  uid uuid:=auth.uid(); r public.doors_runs%rowtype; gold_now boolean; age_ms bigint;
  n integer; old_count integer; new_find boolean; elapsed integer;
  before_ms bigint; after_ms bigint; rate integer; base integer:=0; amt integer:=0;
  mult numeric; blocked boolean:=false;
begin
  if uid is null or p_doors is null or p_doors not between 0 and 10000
    or p_active_ms is null or p_active_ms<0 or p_pickup not between 0 and 4095
  then return jsonb_build_object('success',false,'message','invalid'); end if;

  perform pg_advisory_xact_lock(hashtextextended(uid::text,735));
  select * into r from public.doors_runs where user_id=uid and id=p_run for update;
  if not found or r.game_id is null or r.created_at<now()-interval '2 hours'
    or exists(select from public.doors_runs where user_id=uid and created_at>r.created_at)
  then return jsonb_build_object('success',false,'message','old_run'); end if;

  select g.league='gold' into gold_now from public.games g join public.profiles p on p.id=uid
    where g.id=r.game_id and g.status='approved' and g.code->>'type'='doors2d'
      and (g.code->>'restrictRole' is null or p.role=g.code->>'restrictRole')
      and (g.code->>'restrictUsername' is null or p.username=g.code->>'restrictUsername');
  if not found then return jsonb_build_object('success',false,'message','old_run'); end if;
  age_ms:=floor(extract(epoch from clock_timestamp()-r.created_at)*1000);
  n:=greatest(r.cleared,p_doors);
  old_count:=cardinality(r.claimed);
  new_find:=p_pickup is not null and not (p_pickup=any(r.claimed));

  -- Idempotent confirmations return both balances even after a lost response.
  if n>r.cleared or new_find then
    if n*1500>age_ms or (new_find and (old_count+1)*1000>age_ms)
      or (new_find and old_count>=4+3*n)
    then return jsonb_build_object('success',false,'message','early'); end if;
    -- The browser can only reduce the wall-clock budget. Limit long gaps
    -- between checkpoints, allowing extra time for the library on floor 50.
    elapsed:=greatest(r.active_ms,least(p_active_ms,age_ms,
      r.active_ms + (n-r.cleared)*90000 + (n/50-r.cleared/50)*240000
      + case when new_find then 30000 else 0 end));
    before_ms:=public.doors_effort_ms(r.active_ms,r.cleared,old_count);
    if new_find then r.claimed:=array_append(r.claimed,p_pickup); end if;
    after_ms:=public.doors_effort_ms(elapsed,n,cardinality(r.claimed));
    -- Pre-boost hourly targets from 300 fishing sessions (both leagues).
    rate:=case when gold_now then 7500 else 65000 end;
    -- Difference of cumulative floors preserves fractional rewards.
    base:=(after_ms*rate/3600000)-(before_ms*rate/3600000);
    if base>0 then
      mult:=public.ny_boost_mult(uid)*public.rift_god_mult(uid,null)*public.rift_mark_mult(r.game_id,uid,null);
      amt:=greatest(0,floor(base*mult)::integer);
      blocked:=amt=0;
      if amt>0 then
        if gold_now then
          update public.profiles set gold_stars=gold_stars+amt where id=uid;
          r.earned_gold:=r.earned_gold+amt;
        else
          perform public.add_user_xp(uid,amt);
          r.earned_blue:=r.earned_blue+amt;
        end if;
      end if;
    end if;
    update public.doors_runs set claimed=r.claimed,cleared=n,active_ms=elapsed,
      earned_blue=r.earned_blue,earned_gold=r.earned_gold where id=p_run;
  end if;
  return jsonb_build_object('success',true,'kind',case when gold_now then 'gold' else 'blue' end,
    'amount',amt,'goldTotal',r.earned_gold,'blueTotal',r.earned_blue,'cleared',n,'cursed',blocked);
end $$;
revoke execute on function public.doors_run_start(uuid), public.doors_collect(uuid,integer,integer,integer) from public,anon;
grant execute on function public.doors_run_start(uuid), public.doors_collect(uuid,integer,integer,integer) to authenticated;
