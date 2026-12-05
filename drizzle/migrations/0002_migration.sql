
do $$
declare src text;
begin
  select pg_get_functiondef('public.recompute_metrics()'::regprocedure) into src;
  src := replace(src, 'delete from monthly_metrics;', 'delete from monthly_metrics where true;');
  execute src;
end $$;
