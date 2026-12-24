-- Промокоды из админки: список, создание, включение и выключение, удаление неиспользованных.
-- Только два создателя (shop_is_creator): код выдаёт звёзды, поэтому проверка стоит на сервере.
create or replace function public.promo_admin_list()
returns jsonb language plpgsql stable security definer set search_path to 'pg_catalog','public','pg_temp' as $$
begin
  if not public.shop_is_creator() then return jsonb_build_object('ok',false,'err','Промокоды меняют только создатели'); end if;
  return jsonb_build_object('ok',true,'codes',coalesce((select jsonb_agg(jsonb_build_object('code',c.code,'blue',c.blue_stars,'gold',c.gold_stars,
    'max',c.max_uses,'uses',c.uses_count,'active',c.active,'at',c.created_at,'broken',c.code<>upper(trim(c.code))) order by c.created_at desc) from public.promo_codes c),'[]'::jsonb));
end $$;

create or replace function public.promo_admin_create(p_code text, p_blue integer, p_gold integer, p_max integer default null)
returns jsonb language plpgsql security definer set search_path to 'pg_catalog','public','pg_temp' as $$
declare c text:=upper(trim(coalesce(p_code,''))); b int:=coalesce(p_blue,0); g int:=coalesce(p_gold,0);
begin
  if not public.shop_is_creator() then return jsonb_build_object('ok',false,'err','Промокоды меняют только создатели'); end if;
  if c !~ '^[A-ZА-ЯЁ0-9_-]{3,32}$' then return jsonb_build_object('ok',false,'err','Код: от 3 до 32 символов, только буквы, цифры, «-» и «_»'); end if;
  if b<0 or g<0 or b>100000000 or g>100000000 then return jsonb_build_object('ok',false,'err','Звёзд может быть от 0 до 100 000 000'); end if;
  if b=0 and g=0 then return jsonb_build_object('ok',false,'err','Укажи награду: золотые или синие звёзды'); end if;
  if p_max is not null and (p_max<1 or p_max>1000000) then return jsonb_build_object('ok',false,'err','Активаций может быть от 1 до 1 000 000'); end if;
  if exists(select 1 from public.promo_codes where upper(trim(code))=c) then return jsonb_build_object('ok',false,'err','Такой промокод уже есть'); end if;
  insert into public.promo_codes(code,blue_stars,gold_stars,max_uses) values(c,b,g,p_max);
  return public.promo_admin_list();
exception when unique_violation then return jsonb_build_object('ok',false,'err','Такой промокод уже есть');
end $$;

create or replace function public.promo_admin_toggle(p_code text, p_active boolean)
returns jsonb language plpgsql security definer set search_path to 'pg_catalog','public','pg_temp' as $$
begin
  if not public.shop_is_creator() then return jsonb_build_object('ok',false,'err','Промокоды меняют только создатели'); end if;
  update public.promo_codes set active=coalesce(p_active,false) where code=p_code;
  if not found then return jsonb_build_object('ok',false,'err','Промокод не найден'); end if;
  return public.promo_admin_list();
end $$;

-- Использованный код не удаляем: вместе с ним пропала бы история, и его можно было бы активировать ещё раз.
create or replace function public.promo_admin_delete(p_code text)
returns jsonb language plpgsql security definer set search_path to 'pg_catalog','public','pg_temp' as $$
begin
  if not public.shop_is_creator() then return jsonb_build_object('ok',false,'err','Промокоды меняют только создатели'); end if;
  perform 1 from public.promo_codes where code=p_code for update;
  if not found then return jsonb_build_object('ok',false,'err','Промокод не найден'); end if;
  if exists(select 1 from public.promo_redemptions where code=p_code) or (select uses_count from public.promo_codes where code=p_code)>0 then
    return jsonb_build_object('ok',false,'err','Этот код уже активировали, его можно только выключить'); end if;
  delete from public.promo_codes where code=p_code;
  return public.promo_admin_list();
end $$;

revoke all on function public.promo_admin_list(), public.promo_admin_create(text,integer,integer,integer), public.promo_admin_toggle(text,boolean), public.promo_admin_delete(text) from public, anon;
grant execute on function public.promo_admin_list(), public.promo_admin_create(text,integer,integer,integer), public.promo_admin_toggle(text,boolean), public.promo_admin_delete(text) to authenticated;

-- Лимит активаций держится и тогда, когда код вводят несколько человек одновременно.
do $do$
declare d text; n text;
begin
  d:=pg_get_functiondef('public.redeem_promo_code(text,uuid)'::regprocedure);
  n:=replace(d,'where code = upper(trim(p_code)) and active = true;','where code = upper(trim(p_code)) and active = true for update;');
  if n=d then raise exception 'не нашёл строку в redeem_promo_code'; end if;
  execute n;
end $do$;
