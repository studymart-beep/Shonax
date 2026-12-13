-- Notifications, appearance/regional preferences, and MFA recovery codes.
--
-- This migration is additive. It does not alter or remove existing payment,
-- payout, merchant or profile data.
--
-- Apply through the Supabase migration workflow. This file is not executed by
-- the application at runtime.

-- ---------------------------------------------------------------------------
-- Appearance and regional preferences
-- ---------------------------------------------------------------------------
alter table public.account_settings
  add column if not exists theme text not null default 'system',
  add column if not exists language text not null default 'en',
  add column if not exists country text not null default 'NG',
  add column if not exists date_format text not null default 'system',
  add column if not exists currency_display text not null default 'symbol',
  add column if not exists notify_payment_link_activity boolean not null default true,
  add column if not exists notify_payout_account boolean not null default true;

alter table public.account_settings
  drop constraint if exists account_settings_theme_check,
  add constraint account_settings_theme_check
    check (theme in ('light', 'dark', 'system')),
  drop constraint if exists account_settings_language_check,
  add constraint account_settings_language_check
    check (language in ('en')),
  drop constraint if exists account_settings_country_check,
  add constraint account_settings_country_check
    check (country ~ '^[A-Z]{2}$'),
  drop constraint if exists account_settings_date_format_check,
  add constraint account_settings_date_format_check
    check (date_format in ('system', 'DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD')),
  drop constraint if exists account_settings_currency_display_check,
  add constraint account_settings_currency_display_check
    check (currency_display in ('symbol', 'code'));

comment on column public.account_settings.theme is
  'UI theme preference: light, dark or system. Stored so it can be restored on another device.';
comment on column public.account_settings.language is
  'Interface language preference. Only en has a translated interface today.';
comment on column public.account_settings.country is
  'Two-letter ISO 3166-1 country/region preference.';
comment on column public.account_settings.date_format is
  'Preferred display date format. Transaction timestamps remain authoritative ISO values.';
comment on column public.account_settings.currency_display is
  'Display preference only. Stored transaction currencies and amounts are never changed.';

-- ---------------------------------------------------------------------------
-- In-app notifications
-- ---------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  category text not null,
  title text not null,
  body text not null,
  metadata jsonb not null default '{}'::jsonb,
  -- Stable business-event key. A unique (owner_id, dedupe_key) pair makes
  -- notification creation idempotent even when webhooks are retried.
  dedupe_key text not null,
  in_app boolean not null default true,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint notifications_category_check check (
    category in (
      'payment_successful',
      'payment_failed',
      'payment_pending',
      'payment_link_activity',
      'security_alert',
      'account_update',
      'payout_account'
    )
  ),
  constraint notifications_owner_dedupe_unique unique (owner_id, dedupe_key)
);

create index if not exists notifications_owner_created_idx
  on public.notifications (owner_id, created_at desc);

create index if not exists notifications_owner_unread_idx
  on public.notifications (owner_id)
  where read_at is null and in_app = true;

alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;
grant select, insert, update, delete on public.notifications to service_role;

drop policy if exists "Owners can view own notifications" on public.notifications;
create policy "Owners can view own notifications"
  on public.notifications
  for select
  using (auth.uid() = owner_id);

-- Writes stay on the service-role backend. A client cannot create or edit a
-- notification even if it can read its own rows.

-- ---------------------------------------------------------------------------
-- Email delivery queue (provider-confirmed status only)
-- ---------------------------------------------------------------------------
create table if not exists public.notification_deliveries (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null references public.notifications (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  channel text not null default 'email',
  recipient text not null default '',
  -- Subject/body are persisted so a retry sends the original message rather
  -- than a generic placeholder.
  subject text not null default '',
  body text not null default '',
  status text not null default 'queued',
  attempts integer not null default 0,
  max_attempts integer not null default 5,
  last_error text,
  next_attempt_at timestamptz not null default now(),
  provider_message_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint notification_deliveries_channel_check check (channel in ('email')),
  constraint notification_deliveries_status_check check (
    status in ('queued', 'sending', 'delivered', 'failed', 'skipped', 'not_configured')
  ),
  constraint notification_deliveries_attempts_check check (
    attempts >= 0 and max_attempts >= 1 and attempts <= max_attempts
  ),
  constraint notification_deliveries_unique unique (notification_id, channel)
);

create index if not exists notification_deliveries_due_idx
  on public.notification_deliveries (next_attempt_at)
  where status = 'queued';

create index if not exists notification_deliveries_owner_idx
  on public.notification_deliveries (owner_id);

alter table public.notification_deliveries enable row level security;
revoke all on public.notification_deliveries from anon, authenticated;
grant select, insert, update, delete on public.notification_deliveries to service_role;

drop trigger if exists set_notification_deliveries_updated_at
  on public.notification_deliveries;
create trigger set_notification_deliveries_updated_at
  before update on public.notification_deliveries
  for each row execute function public.set_updated_at();

-- No authenticated policy is created. Delivery state is operational data and
-- only the backend service role may read or change it.

-- ---------------------------------------------------------------------------
-- MFA recovery codes (salted scrypt hashes only)
-- ---------------------------------------------------------------------------
create table if not exists public.mfa_recovery_codes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  code_hash text not null,
  used_at timestamptz,
  created_at timestamptz not null default now(),
  constraint mfa_recovery_codes_owner_hash_unique unique (owner_id, code_hash)
);

create index if not exists mfa_recovery_codes_owner_unused_idx
  on public.mfa_recovery_codes (owner_id)
  where used_at is null;

alter table public.mfa_recovery_codes enable row level security;
revoke all on public.mfa_recovery_codes from anon, authenticated;
grant select, insert, update, delete on public.mfa_recovery_codes to service_role;

-- Recovery code hashes are never readable from the client. All verification
-- happens on the backend with a timing-safe comparison.
