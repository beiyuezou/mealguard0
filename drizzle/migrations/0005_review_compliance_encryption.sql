alter table public.datasets add column if not exists source_platform text not null default '浙江省公共数据开放平台';
alter table public.datasets add column if not exists source_name text;
alter table public.datasets add column if not exists downloaded_on date;
alter table public.datasets add column if not exists review_status text not null default 'pending';
alter table public.datasets add column if not exists reviewed_by text;
alter table public.datasets add column if not exists reviewed_at timestamptz;
update public.datasets set review_status = 'approved' where review_status = 'pending';
update public.datasets set source_platform = '示例数据（非平台数据）' where is_sample;

alter table public.review_flags add column if not exists conclusion text;
alter table public.review_flags add column if not exists reviewer text;

create type public.app_role as enum ('admin', 'reviewer');
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;
create policy "read own roles" on public.user_roles for select to authenticated using (user_id = auth.uid());

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.user_roles where user_id = _user_id and role = _role) $$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

create or replace function public.first_user_admin()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if not exists (select 1 from public.user_roles where role = 'admin') then
    insert into public.user_roles (user_id, role) values (new.id, 'admin'), (new.id, 'reviewer');
  end if;
  return new;
end $$;
create trigger on_auth_user_first_admin after insert on auth.users for each row execute function public.first_user_admin();

create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor text,
  action text not null,
  target text,
  detail jsonb
);
grant all on public.audit_log to service_role;
alter table public.audit_log enable row level security;

create table public.corrections (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  license text,
  month date,
  content text not null,
  contact_enc text,
  status text not null default 'pending',
  resolution text,
  reviewer text,
  resolved_at timestamptz
);
grant all on public.corrections to service_role;
alter table public.corrections enable row level security;

do $$
declare t text; fn text; def text;
begin
  foreach t in array array['retention','invoice','temp_alert','disinfection','trace','menu','check','fund_flow','meal_fee','diners','swill','purchase_filing','cert_tag','znm_promise'] loop
    execute format('create view public.approved_rec_%1$s as select r.* from public.rec_%1$s r where r.dataset_id in (select id from public.datasets where review_status = ''approved'')', t);
    execute format('revoke all on public.approved_rec_%s from public, anon, authenticated', t);
    execute format('grant select on public.approved_rec_%s to service_role', t);
  end loop;
  foreach fn in array array['recompute_metrics','recompute_reconcile','recompute_metrics_hours'] loop
    def := pg_get_functiondef(('public.' || fn)::regproc);
    def := regexp_replace(def, '\m(public\.)?rec_(\w+)\M', 'approved_rec_\2', 'g');
    execute def;
  end loop;
end $$;