-- Доступ к игре: вторая дата смены режима (например: сначала открыть для всех, потом закрыть для гостей).
-- Уже поставленный таймер не меняется. Ближайшие смены видят все посетители: по ним сайт показывает таймер.
alter table public.game_access
  add column if not exists next2_mode text,
  add column if not exists switch2_at timestamptz;
alter table public.game_access
  add constraint game_access_step2 check (
    (next2_mode is null) = (switch2_at is null)
    and (next2_mode is null or next2_mode in ('admin','booster','all'))
    and (switch2_at is null or (switch_at is not null and switch2_at > switch_at)));

create or replace function public.game_access_mode(p_game uuid)
returns text language sql stable security definer set search_path to 'pg_catalog','public','pg_temp' as $$
  select case when a.switch2_at is not null and now()>=a.switch2_at then a.next2_mode
              when a.switch_at is not null and now()>=a.switch_at then a.next_mode else a.mode end
    from public.game_access a where a.game_id=p_game
$$;

create or replace function public.game_access_get()
returns jsonb language sql stable security definer set search_path to 'pg_catalog','public','pg_temp' as $$
  select jsonb_build_object('now',now(),'can',public.shop_is_creator(),'games',coalesce((
    select jsonb_object_agg(a.game_id, jsonb_build_object('mode',public.game_access_mode(a.game_id),'ok',public.game_access_ok(a.game_id,auth.uid()),'steps',s.steps)
      || case when public.shop_is_creator() and jsonb_array_length(s.steps)>0 then jsonb_build_object('next',s.steps->0->'mode','at',s.steps->0->'at') else '{}'::jsonb end)
    from public.game_access a cross join lateral (
      select coalesce(jsonb_agg(jsonb_build_object('mode',v.m,'at',v.t) order by v.t),'[]'::jsonb) steps
        from (values (a.next_mode,a.switch_at),(a.next2_mode,a.switch2_at)) v(m,t) where v.t>now()) s),'{}'::jsonb))
$$;

-- p_steps: [] | [{"mode":"all","at":"..."}] | [{...},{"mode":"booster","at":"..."}]
create or replace function public.game_access_plan(p_game uuid, p_mode text, p_steps jsonb default '[]'::jsonb)
returns jsonb language plpgsql security definer set search_path to 'pg_catalog','public','pg_temp' as $$
declare n int; m1 text; m2 text; t1 timestamptz; t2 timestamptz;
begin
  if not public.shop_is_creator() then return jsonb_build_object('ok',false,'err','Доступ меняют только создатели'); end if;
  if p_mode is null or p_mode not in ('admin','booster','all') then return jsonb_build_object('ok',false,'err','Неизвестный режим'); end if;
  p_steps:=coalesce(p_steps,'[]'::jsonb);
  if jsonb_typeof(p_steps)<>'array' then return jsonb_build_object('ok',false,'err','Неверный список дат'); end if;
  n:=jsonb_array_length(p_steps);
  if n>2 then return jsonb_build_object('ok',false,'err','Можно поставить не больше двух дат'); end if;
  begin
    m1:=p_steps->0->>'mode'; t1:=(p_steps->0->>'at')::timestamptz; m2:=p_steps->1->>'mode'; t2:=(p_steps->1->>'at')::timestamptz;
  exception when others then return jsonb_build_object('ok',false,'err','Не понял дату'); end;
  if n>=1 then
    if m1 is null or m1 not in ('admin','booster','all') or t1 is null then return jsonb_build_object('ok',false,'err','Для первой даты нужны и режим, и время'); end if;
    if m1=p_mode then return jsonb_build_object('ok',false,'err','Первая дата должна включать другой режим'); end if;
    if t1<=now()+interval '10 seconds' then return jsonb_build_object('ok',false,'err','Первая дата уже прошла'); end if;
    if t1>now()+interval '1 year' then return jsonb_build_object('ok',false,'err','Таймер — не дальше года'); end if;
  end if;
  if n=2 then
    if m2 is null or m2 not in ('admin','booster','all') or t2 is null then return jsonb_build_object('ok',false,'err','Для второй даты нужны и режим, и время'); end if;
    if m2=m1 then return jsonb_build_object('ok',false,'err','Вторая дата должна включать другой режим'); end if;
    if t2<=t1 then return jsonb_build_object('ok',false,'err','Вторая дата должна быть позже первой'); end if;
    if t2>now()+interval '1 year' then return jsonb_build_object('ok',false,'err','Таймер — не дальше года'); end if;
  end if;
  if not exists(select 1 from public.games where id=p_game) then return jsonb_build_object('ok',false,'err','Игра не найдена'); end if;
  insert into public.game_access(game_id,mode,next_mode,switch_at,next2_mode,switch2_at,updated_by,updated_at) values(p_game,p_mode,m1,t1,m2,t2,auth.uid(),now())
    on conflict (game_id) do update set mode=excluded.mode,next_mode=excluded.next_mode,switch_at=excluded.switch_at,
      next2_mode=excluded.next2_mode,switch2_at=excluded.switch2_at,updated_by=excluded.updated_by,updated_at=now();
  return jsonb_build_object('ok',true)||public.game_access_get();
end $$;
revoke all on function public.game_access_plan(uuid,text,jsonb) from public, anon;
grant execute on function public.game_access_plan(uuid,text,jsonb) to authenticated;

-- Старая страница, открытая до обновления, продолжает работать: ставит одну дату.
create or replace function public.game_access_set(p_game uuid, p_mode text, p_next text default null, p_at timestamptz default null)
returns jsonb language plpgsql security definer set search_path to 'pg_catalog','public','pg_temp' as $$
begin
  if (p_next is null)<>(p_at is null) then return jsonb_build_object('ok',false,'err','Для таймера нужны и режим, и время'); end if;
  return public.game_access_plan(p_game,p_mode,case when p_next is null then '[]'::jsonb else jsonb_build_array(jsonb_build_object('mode',p_next,'at',p_at)) end);
end $$;
