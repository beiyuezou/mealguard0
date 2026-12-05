
create or replace function public.recompute_metrics_hours(p_hours numeric default 48) returns void language plpgsql security definer set search_path = public as $$
begin
  perform recompute_metrics();
  update monthly_metrics mm set retention_ok = coalesce(x.ok, 0)
  from (select license, date_trunc('month', sample_at)::date m,
          count(*) filter (where destroy_at - sample_at >= make_interval(secs => p_hours * 3600)) ok
        from rec_retention where sample_at is not null and destroy_at is not null group by 1,2) x
  where x.license = mm.license and x.m = mm.month;
end $$;
revoke all on function public.recompute_metrics_hours(numeric) from public, anon, authenticated;
grant execute on function public.recompute_metrics_hours(numeric) to service_role;
