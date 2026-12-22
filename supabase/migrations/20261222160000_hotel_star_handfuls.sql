-- Hotel stars come only from searched drawers and chests, never from doors.
-- The server rolls the handful. Pickup ids from 2048 up are closed chests and safes.
create function public.doors_handful(p_closed boolean)
returns integer language sql volatile set search_path=pg_catalog as $$
  with roll as materialized (select random()*100 as v)
  select case when p_closed then
    case when v<16 then 5 when v<31 then 10 when v<45 then 15 when v<58 then 25 when v<70 then 50
      when v<80 then 75 when v<88 then 100 when v<93.5 then 125 when v<97.3 then 150 else 200 end
  else
    case when v<30 then 5 when v<54 then 10 when v<71 then 15 when v<83 then 25 when v<91 then 50
      when v<95 then 75 when v<97.5 then 100 when v<98.7 then 125 when v<99.5 then 150 else 200 end
  end from roll
$$;
revoke all on function public.doors_handful(boolean) from public,anon,authenticated;

create or replace function public.doors_collect(p_run uuid,p_doors integer,p_pickup integer,p_active_ms integer)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare
  uid uuid:=auth.uid(); r public.doors_runs%rowtype; gold_now boolean; age_ms bigint;
  n integer; found_count integer; closed_count integer; closed boolean; amt integer:=0; blocked boolean:=false;
begin
  if uid is null or p_doors is null or p_doors not between 0 and 10000
    or p_active_ms is null or p_active_ms<0 or p_pickup not between 0 and 4095
  then return jsonb_build_object('success',false,'message','invalid'); end if;

  perform pg_advisory_xact_lock(hashtextextended(uid::text,735));
  select * into r from public.doors_runs where user_id=uid and id=p_run for update;
  if not found or r.game_id is null or r.created_at<now()-interval '4 hours'
    or exists(select from public.doors_runs where user_id=uid and created_at>r.created_at)
  then return jsonb_build_object('success',false,'message','old_run'); end if;

  select g.league='gold' into gold_now from public.games g join public.profiles p on p.id=uid
    where g.id=r.game_id and g.status='approved' and g.code->>'type'='doors2d'
      and (g.code->>'restrictRole' is null or p.role=g.code->>'restrictRole')
      and (g.code->>'restrictUsername' is null or p.username=g.code->>'restrictUsername');
  if not found then return jsonb_build_object('success',false,'message','old_run'); end if;
  age_ms:=floor(extract(epoch from clock_timestamp()-r.created_at)*1000);
  n:=greatest(r.cleared,p_doors);

  -- A repeated confirmation returns both balances even after a lost response.
  if p_pickup is not null and not (p_pickup=any(r.claimed)) then
    closed:=p_pickup>=2048;
    found_count:=cardinality(r.claimed);
    select count(*) into closed_count from unnest(r.claimed) c where c>=2048;
    -- A full run holds about 220 handfuls in 100 rooms, about 8 of them closed.
    if n*1500>age_ms or (found_count+1)*1000>age_ms
      or found_count>=10+5*n or (closed and closed_count>=4+n/2)
    then return jsonb_build_object('success',false,'message','early'); end if;
    amt:=greatest(0,floor(public.doors_handful(closed)
      *public.ny_boost_mult(uid)*public.rift_god_mult(uid,null)*public.rift_mark_mult(r.game_id,uid,null))::integer);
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
    update public.doors_runs set claimed=array_append(r.claimed,p_pickup),cleared=n,
      active_ms=greatest(r.active_ms,least(p_active_ms,age_ms)),
      earned_blue=r.earned_blue,earned_gold=r.earned_gold where id=p_run;
  end if;
  return jsonb_build_object('success',true,'kind',case when gold_now then 'gold' else 'blue' end,
    'amount',amt,'goldTotal',r.earned_gold,'blueTotal',r.earned_blue,'cleared',n,'cursed',blocked);
end $$;
