-- Run as migration owner. Pure calculations, no changes to balances.
do $test$
declare
  elapsed bigint;
  check_ms bigint;
  d integer;
begin
  assert public.doors_effort_ms(0,0,0)=0;
  assert public.doors_effort_ms(0,100,10)=0;
  assert public.doors_effort_ms(60000,5,0)>public.doors_effort_ms(60000,4,0);
  assert public.doors_effort_ms(60000,5,1)>public.doors_effort_ms(60000,5,0);
  assert public.doors_effort_ms(60000,5,0)-public.doors_effort_ms(60000,4,0)
       > public.doors_effort_ms(60000,4,0)-public.doors_effort_ms(60000,3,0);
  -- 60, 30, 15, 8 and 6 seconds per door, one pickup every four doors.
  foreach d in array array[60,120,240,450,600] loop
    elapsed:=public.doors_effort_ms(3600000,d,d/4);
    assert elapsed*7500/3600000 between 6900 and 8400;
    assert elapsed*65000/3600000 between 59000 and 72800;
    assert elapsed>coalesce(check_ms,0);
    check_ms:=elapsed;
  end loop;
  assert public.doors_effort_ms(7200000,10000,4096)<=7200000*1.12;
  assert not has_function_privilege('anon','public.doors_collect(uuid,integer,integer,integer)','execute');
  assert has_function_privilege('authenticated','public.doors_collect(uuid,integer,integer,integer)','execute');
  assert not has_function_privilege('authenticated','public.doors_effort_ms(integer,integer,integer)','execute');
end $test$;
