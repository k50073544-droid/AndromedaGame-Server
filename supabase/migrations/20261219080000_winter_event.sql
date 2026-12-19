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
  pool := c;
  if bonus>0 then
    rw := jsonb_build_object('k','gold','min',bonus,'max',bonus,'p',100);
    items := items || jsonb_build_array(public.ny_apply(uid,p_test,rw,c,guest) || '{"bonus":true}'::jsonb);
  end if;
  -- Last slot always rolls a potion. The other rolls retain configured weights.
  for i in 1..n loop
    rw := public.ny_roll(case when i=n then potions else pool end,guest,false);
    items := items || jsonb_build_array(public.ny_apply(uid,p_test,rw,c,guest));
    if rw->>'k'='manual' then
      select jsonb_build_object('rewards',jsonb_agg(r)) into pool
        from jsonb_array_elements(pool->'rewards') r where r->>'k'<>'manual';
    end if;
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
  k text;
begin
  if not public.ny_is_admin() then raise exception 'no_rights'; end if;
  if p is null or jsonb_typeof(p)<>'object' or jsonb_typeof(p->'rewards') is distinct from 'array' then
    raise exception 'ny_bad_cfg';
  end if;
  if length(p::text)>60000 then raise exception 'ny_too_big'; end if;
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
    if not coalesce((r->>'on')::boolean,true) or coalesce((r->>'w')::numeric,0)<=0 then continue; end if;
    case r->>'k'
      when 'potion' then
        if coalesce((r->>'mult')::numeric,0) not between 1.5 and 5
           or coalesce((r->>'min')::int,0) not between 1 and 960 then raise exception 'ny_bad_cfg'; end if;
        has_potion := true;
      when 'item' then
        if not exists(select 1 from public.shop_items where id::text=r->>'item') then raise exception 'ny_bad_cfg'; end if;
      when 'manual' then
        if coalesce(btrim(r->>'label'),'')='' then raise exception 'ny_bad_cfg'; end if;
      when 'gold','xp','tickets','blue' then
        if coalesce((r->>'min')::int,0)<0 or coalesce((r->>'max')::int,0)<(r->>'min')::int then raise exception 'ny_bad_cfg'; end if;
      else raise exception 'ny_bad_cfg';
    end case;
  end loop;
  if not has_potion then raise exception 'ny_bad_cfg'; end if;
  insert into public.ny_cfg(id,cfg,updated_at) values(1,p,now())
    on conflict(id) do update set cfg=excluded.cfg,updated_at=now();
  return public.ny_admin_get();
end
$$;

-- Only the public event operations should call these internal helpers.
revoke execute on function
  public.ny_apply(uuid,boolean,jsonb,jsonb,boolean),
  public.ny_boost_topup(jsonb), public.ny_credit(uuid,text,bigint),
  public.ny_debit(uuid,bigint,text), public.ny_grant_item(uuid,text),
  public.ny_grant_guest(uuid,text), public.ny_me(uuid,boolean,jsonb),
  public.ny_prize_code(bigint)
from public, anon, authenticated;
