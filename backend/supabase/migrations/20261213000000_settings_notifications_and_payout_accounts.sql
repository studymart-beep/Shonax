-- Settings: notification preference storage and merchant payout accounts.
--
-- Notification delivery (email / in-app) is not implemented by this migration.
-- These columns only persist the choices a merchant makes in Settings so the
-- delivery layer can honour them once it exists.
--
-- Apply through Supabase migrations. This file is not executed by the app.

-- ---------------------------------------------------------------------------
-- Granular notification preferences
-- ---------------------------------------------------------------------------
alter table public.account_settings
  add column if not exists notify_successful_payments boolean not null default true,
  add column if not exists notify_failed_payments boolean not null default true,
  add column if not exists notify_pending_payments boolean not null default true,
  add column if not exists notify_account_updates boolean not null default true,
  add column if not exists notify_security_alerts boolean not null default true,
  add column if not exists notify_email boolean not null default true,
  add column if not exists notify_in_app boolean not null default true;

comment on column public.account_settings.notify_successful_payments is
  'Merchant preference for successful-payment notifications. Delivery is implemented separately.';
comment on column public.account_settings.notify_email is
  'Merchant email-channel preference. This column does not prove email delivery is configured.';

-- ---------------------------------------------------------------------------
-- Merchant payout accounts (Paystack subaccount onboarding)
-- ---------------------------------------------------------------------------
create table if not exists public.payout_accounts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users (id) on delete cascade,
  bank_name text not null,
  -- Masked value only (for example ****1234). Raw bank account numbers are
  -- never persisted; they are used for provider onboarding and discarded.
  account_number text not null,
  verified_account_name text,
  subaccount_code text,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists payout_accounts_owner_idx
  on public.payout_accounts (owner_id);

alter table public.payout_accounts enable row level security;
revoke all on public.payout_accounts from anon, authenticated;
grant select, insert, update, delete on public.payout_accounts to service_role;

-- No authenticated policy is created: payout account reads and writes go
-- through the authenticated backend, which scopes every query by owner_id.

drop trigger if exists set_payout_accounts_updated_at on public.payout_accounts;
create trigger set_payout_accounts_updated_at
  before update on public.payout_accounts
  for each row execute function public.set_updated_at();
