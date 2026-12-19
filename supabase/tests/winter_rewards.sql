-- Run as the migration owner. Pure draws, no inventory or account changes.
do $test$
declare
  config jsonb := '{"rewards":[
    {"k":"xp","w":50,"mw":0},
    {"k":"gold","w":25,"mw":0},
    {"k":"item","w":0,"mw":0,"guaranteed":true},
    {"k":"potion","w":0,"mw":4},
    {"k":"manual","w":0,"mw":0}
  ]}'::jsonb;
  reward jsonb;
begin
  reward := public.ny_roll(config,true,false);
  assert reward->>'k'='gold' and (reward->>'p')::numeric=100;
  reward := public.ny_roll(config,false,true);
  assert reward->>'k'='potion' and (reward->>'p')::numeric=100;
  assert (public.ny_pubcfg(config)#>>'{rw,2,guaranteed}')::boolean;
  assert (public.ny_pubcfg(config)#>>'{rw,3,mw}')::numeric=4;

  -- Excluding XP for a guest must not increase the manual prize percentage.
  config := jsonb_set(config,'{rewards,4,w}','0.3');
  reward := public.ny_roll(config,true,false);
  assert (reward->>'k'='gold' and (reward->>'p')::numeric=99.7)
      or (reward->>'k'='manual' and (reward->>'p')::numeric=0.3);
  begin
    perform public.ny_roll(jsonb_set(config,'{rewards,4,w}','100'),false,false);
    raise exception 'An all-manual pool should be rejected';
  exception when others then
    if sqlerrm<>'ny_no_rewards' then raise; end if;
  end;
  assert not has_function_privilege('anon','public.ny_roll(jsonb,boolean,boolean)','EXECUTE');
  assert not has_function_privilege('authenticated','public.ny_apply(uuid,boolean,jsonb,jsonb,boolean)','EXECUTE');
end
$test$;
