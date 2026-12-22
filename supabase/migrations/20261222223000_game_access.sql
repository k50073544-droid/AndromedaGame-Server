-- Доступ к игре: только администрация / бустеры (аккаунты) / все, плюс смена режима по таймеру.
-- Менять могут только два создателя (shop_is_creator). Таймер не требует cron: режим вычисляется в момент запроса.
create table if not exists public.game_access (
  game_id uuid primary key references public.games(id) on delete cascade,
  mode text not null default 'admin' check (mode in ('admin','booster','all')),
  next_mode text check (next_mode in ('admin','booster','all')),
  switch_at timestamptz,
  updated_by uuid,
  updated_at timestamptz not null default now(),
  check ((next_mode is null) = (switch_at is null))
);
alter table public.game_access enable row level security;
revoke all on public.game_access from anon, authenticated;

create or replace function public.game_access_mode(p_game uuid)
returns text language sql stable security definer set search_path to 'pg_catalog','public','pg_temp' as $$
  select case when a.switch_at is not null and now()>=a.switch_at then a.next_mode else a.mode end
    from public.game_access a where a.game_id=p_game
$$;

create or replace function public.game_access_ok(p_game uuid, p_uid uuid)
returns boolean language sql stable security definer set search_path to 'pg_catalog','public','pg_temp' as $$
  select case coalesce(public.game_access_mode(p_game),'legacy')
    when 'all' then true
    when 'booster' then exists(select 1 from public.profiles p where p.id=p_uid and p.role is distinct from 'visitor'
      and not (coalesce(p.is_banned,false) and (p.ban_until is null or p.ban_until>now())))
    when 'admin' then exists(select 1 from public.profiles p where p.id=p_uid and p.role='admin')
    else exists(select 1 from public.games g left join public.profiles p on p.id=p_uid where g.id=p_game
      and (g.code->>'restrictRole' is null or p.role=g.code->>'restrictRole')
      and (g.code->>'restrictUsername' is null or p.username=g.code->>'restrictUsername'))
  end
$$;
revoke all on function public.game_access_mode(uuid) from public, anon, authenticated;
revoke all on function public.game_access_ok(uuid,uuid) from public, anon, authenticated;

-- Что видит сайт: режим и «можно ли мне». Таймер отдаём только создателям.
create or replace function public.game_access_get()
returns jsonb language sql stable security definer set search_path to 'pg_catalog','public','pg_temp' as $$
  select jsonb_build_object('now',now(),'can',public.shop_is_creator(),'games',coalesce((
    select jsonb_object_agg(a.game_id, jsonb_build_object('mode',public.game_access_mode(a.game_id),'ok',public.game_access_ok(a.game_id,auth.uid()))
      || case when public.shop_is_creator() and a.switch_at>now() then jsonb_build_object('next',a.next_mode,'at',a.switch_at) else '{}'::jsonb end)
    from public.game_access a),'{}'::jsonb))
$$;

create or replace function public.game_access_set(p_game uuid, p_mode text, p_next text default null, p_at timestamptz default null)
returns jsonb language plpgsql security definer set search_path to 'pg_catalog','public','pg_temp' as $$
begin
  if not public.shop_is_creator() then return jsonb_build_object('ok',false,'err','Доступ меняют только создатели'); end if;
  if p_mode is null or p_mode not in ('admin','booster','all') then return jsonb_build_object('ok',false,'err','Неизвестный режим'); end if;
  if (p_next is null)<>(p_at is null) then return jsonb_build_object('ok',false,'err','Для таймера нужны и режим, и время'); end if;
  if p_next is not null then
    if p_next not in ('admin','booster','all') then return jsonb_build_object('ok',false,'err','Неизвестный режим таймера'); end if;
    if p_next=p_mode then return jsonb_build_object('ok',false,'err','Таймер должен включать другой режим'); end if;
    if p_at<=now()+interval '10 seconds' then return jsonb_build_object('ok',false,'err','Это время уже прошло'); end if;
    if p_at>now()+interval '1 year' then return jsonb_build_object('ok',false,'err','Таймер — не дальше года'); end if;
  end if;
  if not exists(select 1 from public.games where id=p_game) then return jsonb_build_object('ok',false,'err','Игра не найдена'); end if;
  insert into public.game_access(game_id,mode,next_mode,switch_at,updated_by,updated_at) values(p_game,p_mode,p_next,p_at,auth.uid(),now())
    on conflict (game_id) do update set mode=excluded.mode,next_mode=excluded.next_mode,switch_at=excluded.switch_at,updated_by=excluded.updated_by,updated_at=now();
  return jsonb_build_object('ok',true)||public.game_access_get();
end $$;
revoke all on function public.game_access_set(uuid,text,text,timestamptz) from public, anon;
grant execute on function public.game_access_set(uuid,text,text,timestamptz) to authenticated;
revoke all on function public.game_access_get() from public;
grant execute on function public.game_access_get() to anon, authenticated;

-- Отель стартует как сейчас: только администрация.
insert into public.game_access(game_id,mode) select id,'admin' from public.games where code->>'type'='doors2d' on conflict do nothing;

-- Забег с наградами и сбор звёзд проверяют тот же доступ.
do $do$
declare d text; n text; k int:=0; f text;
begin
  foreach f in array array['public.doors_run_start(uuid)','public.doors_collect(uuid,integer,integer,integer)'] loop
    d:=pg_get_functiondef(f::regprocedure);
    n:=regexp_replace(d,'and \((games|g)\.code->>''restrictRole'' is null or p\.role=\1\.code->>''restrictRole''\)\s+and \(\1\.code->>''restrictUsername'' is null or p\.username=\1\.code->>''restrictUsername''\)','and public.game_access_ok(\1.id,uid)');
    if n=d then raise exception 'не нашёл проверку доступа в %',f; end if;
    execute n;
  end loop;
end $do$;
