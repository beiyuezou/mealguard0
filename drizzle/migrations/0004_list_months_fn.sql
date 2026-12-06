create or replace function public.list_months() returns setof date language sql stable security definer set search_path = public as $$
  select distinct month from monthly_metrics order by 1
$$;
revoke all on function public.list_months() from public, anon, authenticated;
grant execute on function public.list_months() to service_role;