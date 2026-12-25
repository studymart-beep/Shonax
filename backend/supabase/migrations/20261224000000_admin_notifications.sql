-- Administrator notifications for platform events that need attention,
-- starting with confirmed merchant settlements.
--
-- Service-role only: the admin console authenticates through the backend,
-- which verifies the administrator role before reading or writing. Browser
-- clients never query this table directly.
--
-- Additive only: no existing table, column or financial record is changed.

create table if not exists public.admin_notifications (
  id uuid primary key default gen_random_uuid(),
  category text not null default 'payout',
  title text not null,
  body text not null,
  metadata jsonb not null default '{}'::jsonb,
  -- Idempotency: a replayed settlement can never create a second entry.
  dedupe_key text not null unique,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists admin_notifications_created_idx
  on public.admin_notifications (created_at desc);

create index if not exists admin_notifications_unread_idx
  on public.admin_notifications (created_at desc)
  where read_at is null;

alter table public.admin_notifications enable row level security;

revoke all on public.admin_notifications from anon, authenticated;
grant select, insert, update, delete on public.admin_notifications to service_role;
