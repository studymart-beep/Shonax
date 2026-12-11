-- SHONAX shared backend foundation
-- Trusted roles, account preferences, platform settings and audit logging.
--
-- This migration must be applied through Supabase migrations. It is not applied
-- automatically by the application.

-- ---------------------------------------------------------------------------
-- Trusted server-controlled roles
-- ---------------------------------------------------------------------------
create table if not exists public.user_roles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('user', 'admin')),
  granted_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.user_roles is
  'Trusted SHONAX roles. Only the backend service role may read or write this table. Frontend metadata never grants admin access.';

alter table public.user_roles enable row level security;
revoke all on public.user_roles from anon, authenticated;
grant select, insert, update, delete on public.user_roles to service_role;

-- No policies are intentionally created: the table is server-only.
-- Admin provisioning example (run manually by an operator):
--   insert into public.user_roles (user_id, role)
--   select id, 'admin' from auth.users where email = 'admin@example.com'
--   on conflict (user_id) do update set role = 'admin', updated_at = now();

-- ---------------------------------------------------------------------------
-- Account preferences
-- ---------------------------------------------------------------------------
create table if not exists public.account_settings (
  owner_id uuid primary key references auth.users (id) on delete cascade,
  payout_currency text not null default 'USD' check (payout_currency ~ '^[A-Z]{3}$'),
  timezone text not null default 'UTC',
  notifications_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.account_settings enable row level security;
revoke all on public.account_settings from anon, authenticated;
grant select on public.account_settings to authenticated;
grant select, insert, update, delete on public.account_settings to service_role;

drop policy if exists "Owners can view own account settings" on public.account_settings;
create policy "Owners can view own account settings"
  on public.account_settings
  for select
  to authenticated
  using (auth.uid() = owner_id);

-- ---------------------------------------------------------------------------
-- Platform settings (single row)
-- ---------------------------------------------------------------------------
create table if not exists public.platform_settings (
  id integer primary key default 1 check (id = 1),
  commission_rate_bps integer not null default 0
    check (commission_rate_bps between 0 and 10000),
  default_currency text not null default 'USD' check (default_currency ~ '^[A-Z]{3}$'),
  payouts_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

insert into public.platform_settings (id)
values (1)
on conflict (id) do nothing;

alter table public.platform_settings enable row level security;
revoke all on public.platform_settings from anon, authenticated;
grant select, insert, update, delete on public.platform_settings to service_role;

-- ---------------------------------------------------------------------------
-- Immutable audit log
-- ---------------------------------------------------------------------------
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users (id) on delete set null,
  actor_role text not null default 'system',
  action text not null,
  resource_type text not null,
  resource_id text,
  metadata jsonb not null default '{}'::jsonb,
  ip_address text,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_created_at_idx
  on public.audit_logs (created_at desc);
create index if not exists audit_logs_actor_id_idx
  on public.audit_logs (actor_id);
create index if not exists audit_logs_resource_idx
  on public.audit_logs (resource_type, resource_id);

alter table public.audit_logs enable row level security;
revoke all on public.audit_logs from anon, authenticated;
grant select, insert on public.audit_logs to service_role;

-- ---------------------------------------------------------------------------
-- Shared updated_at trigger function
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.set_updated_at() from public, anon, authenticated;

drop trigger if exists set_user_roles_updated_at on public.user_roles;
create trigger set_user_roles_updated_at
  before update on public.user_roles
  for each row execute function public.set_updated_at();

drop trigger if exists set_account_settings_updated_at on public.account_settings;
create trigger set_account_settings_updated_at
  before update on public.account_settings
  for each row execute function public.set_updated_at();
