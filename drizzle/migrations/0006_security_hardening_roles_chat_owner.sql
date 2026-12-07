drop trigger if exists on_auth_user_first_admin on auth.users;
revoke execute on function public.first_user_admin() from public, anon, authenticated;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = _user_id and role = _role
      and (_user_id = auth.uid() or auth.role() = 'service_role')
  )
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

alter table public.chat_threads add column if not exists owner_id uuid;
create index if not exists chat_threads_owner_idx on public.chat_threads(owner_id, updated_at desc);