-- Run as migration owner. Pure calculations, no changes to balances.
do $test$
declare
  sizes constant integer[]:=array[5,10,15,25,50,75,100,125,150,200];
  open_n integer[]; closed_n integer[]; i integer;
begin
  with rolls as (select public.doors_handful(false) o,public.doors_handful(true) c from generate_series(1,200000))
  select array_agg((select count(*) from rolls where o=s) order by s),
         array_agg((select count(*) from rolls where c=s) order by s)
    into open_n,closed_n from unnest(sizes) s;
  assert (select sum(v) from unnest(open_n) v)=200000;
  assert (select sum(v) from unnest(closed_n) v)=200000;
  -- The larger the handful, the rarer it is. Closed chests have more of the large ones.
  for i in 2..10 loop
    assert open_n[i]<open_n[i-1];
    assert closed_n[i]<closed_n[i-1];
    if i>=5 then assert closed_n[i]>open_n[i]; end if;
  end loop;
  assert not has_function_privilege('anon','public.doors_collect(uuid,integer,integer,integer)','execute');
  assert has_function_privilege('authenticated','public.doors_collect(uuid,integer,integer,integer)','execute');
  assert not has_function_privilege('authenticated','public.doors_handful(boolean)','execute');
end $test$;
