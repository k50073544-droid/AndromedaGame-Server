-- Incremental migration for AndromedaGame. Requires the existing ny_* event.
-- No schedule, inventory, prize, or balance changes at deployment.
-- Keep existing RPC signatures, owners and grants. Fail on unexpected function bodies.
do $winter$
declare
  f regprocedure;
  before_sql text;
  after_sql text;
  patch record;
begin
  for patch in select * from (values
    -- Apply to the server-calculated reward, never to a client-supplied top-up.
    ('public.award_game_action(uuid,uuid,integer)',
     'amt := floor(amt * rift_god_mult(uid, gu)',
     'amt := floor(amt * public.ny_boost_mult(coalesce(uid,gu)) * rift_god_mult(uid, gu)'),
    ('public.fish_claim(uuid,uuid,uuid)',
     'k := rift_god_mult(uid,',
     'k := public.ny_boost_mult(coalesce(uid,p_guest_id)) * rift_god_mult(uid,'),
    -- Never publish another player's guest identifier in the shared scene.
    ('public.ny_state(boolean,uuid)',
     $src$'u', t.user_id, $src$, ''),
    -- Resolve the winning shop item by ID, even if names collide or are edited.
    ('public.ny_apply(uuid,boolean,jsonb,jsonb,boolean)',
     $src$jsonb_build_object('name', rw ->> 'name', 'dupe',$src$,
     $src$jsonb_build_object('item', rw ->> 'item', 'name', rw ->> 'name', 'dupe',$src$),
    -- Serialize concurrent drinks and purchases for the same player.
    ('public.ny_drink(bigint,boolean,uuid)',
     'if exists (select 1 from public.ny_boost',
     'perform pg_advisory_xact_lock(4243,hashtext(uid::text));
      if exists (select 1 from public.ny_boost'),
    ('public.ny_buy_box(integer,boolean,uuid)',
     'if lim > 0 then',
     'perform pg_advisory_xact_lock(4244,hashtext(uid::text));
      if lim > 0 then')
  ) patches(signature,needle,replacement)
  loop
    f := patch.signature::regprocedure;
    before_sql := pg_get_functiondef(f);
    after_sql := replace(before_sql,patch.needle,patch.replacement);
    if before_sql = after_sql then
      raise exception 'Unexpected or already migrated function %',f;
    end if;
    execute after_sql;
  end loop;

  -- A lost creator session must never turn a rehearsal into a live transaction.
  for f in select p.oid::regprocedure from pg_proc p
    where p.pronamespace='public'::regnamespace and p.proname in
    ('ny_buy_box','ny_buy_toy','ny_claim_gift','ny_give_star','ny_drink','ny_open_box')
  loop
    before_sql := pg_get_functiondef(f);
    after_sql := replace(before_sql,
      'p_test := coalesce(p_test, false) and public.ny_is_admin();',
      $src$if p_test and not public.ny_is_admin() then raise exception 'no_rights'; end if;
      p_test := coalesce(p_test,false);$src$);
    if before_sql = after_sql then raise exception 'Unexpected function %',f; end if;
    execute after_sql;
  end loop;
end
$winter$;

-- Public display uses exactly the fields required to calculate both sets of odds.
create or replace function public.ny_pubcfg(c jsonb)
returns jsonb language sql stable security definer set search_path=public
as $$
 select (c - 'rewards') || jsonb_build_object(
   'rw', (select coalesce(jsonb_agg(jsonb_build_object(
     'id', e->>'id', 'k', e->>'k', 'label', e->>'label', 'on', e->'on',
     'w', e->'w', 'mw', e->'mw', 'guaranteed', e->'guaranteed',
     'mult', e->'mult', 'min', e->'min', 'max', e->'max',
     'item', e->'item', 'name', e->'name')), '[]'::jsonb)
     from jsonb_array_elements(c->'rewards') e),
   'designs', to_jsonb(public.ny_designs()));
$$;

-- Legacy signature. flat=true selects mega weights. Manual prizes occupy a
-- fixed percentage of the first roll only. Guest filtering cannot inflate it.
create or replace function public.ny_roll(c jsonb, g boolean, flat boolean default false)
returns jsonb language plpgsql volatile set search_path=public
as $$
declare
  total numeric := 0;
  pct numeric := 0;
  x numeric := random()*100;
  rw jsonb;
  w numeric;
  chosen jsonb;
  pool jsonb := '[]'::jsonb;
begin
  for rw in select value from jsonb_array_elements(c->'rewards') loop
    if not coalesce((rw->>'on')::boolean,true) or
       (g and rw->>'k' not in ('gold','potion','item','manual')) then continue; end if;
    w := coalesce(case when flat then (rw->>'mw')::numeric end,(rw->>'w')::numeric,0);
    if w<=0 then continue; end if;
    if rw->>'k'='manual' then
      pct := pct+w;
      if chosen is null and x<pct then chosen := rw || jsonb_build_object('p',w); end if;
    else
      total := total+w;
      pool := pool || jsonb_build_array(rw || jsonb_build_object('weight',w));
    end if;
  end loop;
  if total<=0 or pct>=100 then raise exception 'ny_no_rewards'; end if;
  if chosen is not null then return chosen; end if;
  x := random()*total;
  for rw in select value from jsonb_array_elements(pool) loop
    w := (rw->>'weight')::numeric;
    x := x-w;
    if x<0 then return (rw-'weight') || jsonb_build_object('p',(100-pct)*w/total); end if;
  end loop;
  raise exception 'ny_no_rewards';
end
$$;

create or replace function public.ny_open_mega(p_test boolean default false, p_guest uuid default null)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare
  uid uuid := public.ny_who(p_guest);
  c jsonb := public.ny_conf();
  guest boolean := public.ny_isg(uid);
  left_n integer;
  items jsonb := '[]'::jsonb;
  pool jsonb;
  potions jsonb;
  rw jsonb;
  n integer := greatest(1,least(coalesce((c->>'mega_rolls')::int,5),12));
  bonus bigint := coalesce((c->>'mega_gold')::bigint,3000);
begin
  if uid is null then raise exception 'ny_auth'; end if;
  if p_test and not public.ny_is_admin() then raise exception 'no_rights'; end if;
  p_test := coalesce(p_test,false);
  if not public.ny_can_use(c,p_test) then raise exception 'ny_closed'; end if;
  update public.ny_inv set mega=mega-1
    where user_id=uid and test=p_test and mega>0 returning mega into left_n;
  if not found then raise exception 'ny_no_mega'; end if;

  select jsonb_build_object('rewards',coalesce(jsonb_agg(r),'[]'::jsonb)) into potions
    from jsonb_array_elements(c->'rewards') r where r->>'k'='potion';
  select jsonb_build_object('rewards',jsonb_agg(r)) into pool
    from jsonb_array_elements(c->'rewards') r where r->>'k'<>'manual';
  if bonus>0 then
    rw := jsonb_build_object('k','gold','min',bonus,'max',bonus,'p',100);
    items := items || jsonb_build_array(public.ny_apply(uid,p_test,rw,c,guest) || '{"bonus":true}'::jsonb);
  end if;
  -- Optional guaranteed extras are independent of the random slots.
  for rw in select value from jsonb_array_elements(c->'rewards')
      where coalesce((value->>'on')::boolean,true) and (value->>'guaranteed')::boolean
        and value->>'k' in ('xp','gold','tickets','potion','item')
        and (not guest or value->>'k' in ('gold','potion','item'))
  loop
    items := items || jsonb_build_array(public.ny_apply(uid,p_test,rw || '{"p":100}'::jsonb,c,guest));
  end loop;
  -- With a single slot only the mandatory potion is drawn.
  for i in 1..n loop
    rw := public.ny_roll(case when i=n then potions when i=1 then c else pool end,guest,true);
    items := items || jsonb_build_array(public.ny_apply(uid,p_test,rw,c,guest));
  end loop;
  insert into public.ny_log(user_id,test,kind,data) values(uid,p_test,'open_mega',jsonb_build_object('n',n));
  return jsonb_build_object('mega',true,'items',items,'megas',left_n);
end
$$;

create or replace function public.ny_admin_set(p jsonb)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare
  c jsonb := public.ny_defaults() || p;
  r jsonb;
  has_potion boolean := false;
  has_regular boolean := false;
  w numeric;
  mw numeric;
  manual_pct numeric := 0;
  mega_pct numeric := 0;
  guaranteed boolean;
  k text;
begin
  if not public.ny_is_admin() then raise exception 'no_rights'; end if;
  if p is null or jsonb_typeof(p)<>'object' or jsonb_typeof(p->'rewards') is distinct from 'array' then
    raise exception 'ny_bad_cfg';
  end if;
  if length(p::text)>60000 then raise exception 'ny_too_big'; end if;
  -- Blue game rewards are XP. This deployment has no blue_stars balance.
  if c->>'currency' is distinct from 'gold' then raise exception 'ny_bad_cfg'; end if;
  if coalesce((c->>'toy_count')::int,0) not between 1 and 120
     or coalesce((c->>'star_goal')::bigint,0)<1
     or coalesce((c->>'mega_rolls')::int,5) not between 1 and 12 then
    raise exception 'ny_bad_cfg';
  end if;
  foreach k in array array['toy_price','toy_limit','star_min','box_price','box_daily','gift_boxes','dupe_stars','keep_days','mega_gold'] loop
    if coalesce((c->>k)::int,0)<0 then raise exception 'ny_bad_cfg'; end if;
  end loop;
  if c->>'start_at' is not null and not coalesce(
       public.ny_ts(c,'start_at') < public.ny_ts(c,'end_at')
       and public.ny_ts(c,'end_at') < public.ny_ts(c,'leave_at')
       and public.ny_ts(c,'gift_at') >= public.ny_ts(c,'start_at')
       and public.ny_ts(c,'gift_at') < public.ny_ts(c,'leave_at'),false)
  then raise exception 'ny_bad_cfg'; end if;
  for r in select value from jsonb_array_elements(c->'rewards') loop
    if not coalesce((r->>'on')::boolean,true) then continue; end if;
    w := coalesce((r->>'w')::numeric,0);
    mw := coalesce((r->>'mw')::numeric,w);
    guaranteed := coalesce((r->>'guaranteed')::boolean,false);
    if w<0 or mw<0 or w>1000000000 or mw>1000000000 then raise exception 'ny_bad_cfg'; end if;
    if w=0 and mw=0 and not guaranteed then continue; end if;
    if w>0 and r->>'k' in ('gold','potion','item') then has_regular := true; end if;
    case r->>'k'
      when 'potion' then
        if coalesce((r->>'mult')::numeric,0) not between 1.5 and 5
           or coalesce((r->>'min')::int,0) not between 1 and 960 then raise exception 'ny_bad_cfg'; end if;
        has_potion := has_potion or mw>0;
      when 'item' then
        if not exists(select 1 from public.shop_items where id::text=r->>'item' and status<>'part') then raise exception 'ny_bad_cfg'; end if;
      when 'manual' then
        if guaranteed then raise exception 'ny_bad_cfg'; end if;
        manual_pct := manual_pct+w;
        mega_pct := mega_pct+mw;
        if coalesce(btrim(r->>'label'),'')='' then raise exception 'ny_bad_cfg'; end if;
      when 'gold','xp','tickets' then
        if coalesce((r->>'min')::int,0)<0 or coalesce((r->>'max')::int,0)<(r->>'min')::int then raise exception 'ny_bad_cfg'; end if;
      else raise exception 'ny_bad_cfg';
    end case;
  end loop;
  if not has_regular or not has_potion or manual_pct>=100 or mega_pct>=100 then raise exception 'ny_bad_cfg'; end if;
  insert into public.ny_cfg(id,cfg,updated_at) values(1,p,now())
    on conflict(id) do update set cfg=excluded.cfg,updated_at=now();
  return public.ny_admin_get();
end
$$;

-- Only the public event operations should call these internal helpers.
revoke execute on function
  public.ny_roll(jsonb,boolean,boolean), public.ny_apply(uuid,boolean,jsonb,jsonb,boolean),
  public.ny_boost_topup(jsonb), public.ny_credit(uuid,text,bigint),
  public.ny_debit(uuid,bigint,text), public.ny_grant_item(uuid,text),
  public.ny_grant_guest(uuid,text), public.ny_me(uuid,boolean,jsonb),
  public.ny_prize_code(bigint)
from public, anon, authenticated;
