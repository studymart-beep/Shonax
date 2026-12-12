-- SHONAX Paystack checkout, payment-link presentation fields and locked FX quotes.
--
-- This migration is additive and safe to run after
-- 20261212000100_create_payment_platform.sql. Historical payments keep their
-- original amount and currency; editing a link never rewrites them.

-- ---------------------------------------------------------------------------
-- Payment-link presentation and customer collection settings
-- ---------------------------------------------------------------------------
alter table public.payment_links
  add column if not exists image_url text,
  add column if not exists collect_name boolean not null default true,
  add column if not exists collect_email boolean not null default true,
  add column if not exists collect_phone boolean not null default false;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'payment_links_image_url_http_check'
      and conrelid = 'public.payment_links'::regclass
  ) then
    alter table public.payment_links
      add constraint payment_links_image_url_http_check
      check (image_url is null or image_url ~ '^https?://[^[:space:]]+$');
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- Exchange-rate snapshots returned by the configured provider adapter
-- ---------------------------------------------------------------------------
create table if not exists public.exchange_rate_snapshots (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  base_currency text not null check (base_currency ~ '^[A-Z]{3}$'),
  rates jsonb not null default '{}'::jsonb,
  source_timestamp timestamptz not null,
  next_update_at timestamptz,
  fetched_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists exchange_rate_snapshots_latest_idx
  on public.exchange_rate_snapshots (provider, base_currency, source_timestamp desc);

-- ---------------------------------------------------------------------------
-- Server-locked FX quotes
-- ---------------------------------------------------------------------------
create table if not exists public.fx_quotes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  payment_link_id uuid not null references public.payment_links (id) on delete cascade,
  base_currency text not null check (base_currency ~ '^[A-Z]{3}$'),
  base_amount_minor bigint not null check (base_amount_minor > 0),
  quote_currency text not null check (quote_currency ~ '^[A-Z]{3}$'),
  rate numeric(28, 12) not null check (rate > 0),
  markup_bps integer not null default 0 check (markup_bps between 0 and 10000),
  converted_amount_minor bigint not null check (converted_amount_minor > 0),
  source text not null,
  source_timestamp timestamptz not null,
  expires_at timestamptz not null,
  consumed_payment_id uuid references public.payments (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists fx_quotes_link_created_idx
  on public.fx_quotes (payment_link_id, created_at desc);
create index if not exists fx_quotes_expires_idx
  on public.fx_quotes (expires_at);

-- ---------------------------------------------------------------------------
-- Payment fields for the charged amount, original base amount and locked FX
-- ---------------------------------------------------------------------------
alter table public.payments
  add column if not exists base_amount_minor bigint,
  add column if not exists base_currency text,
  add column if not exists fx_quote_id uuid references public.fx_quotes (id) on delete set null,
  add column if not exists fx_rate numeric(28, 12),
  add column if not exists fx_rate_source text,
  add column if not exists fx_rate_at timestamptz,
  add column if not exists payment_method text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'payments_base_currency_check'
      and conrelid = 'public.payments'::regclass
  ) then
    alter table public.payments
      add constraint payments_base_currency_check
      check (base_currency is null or base_currency ~ '^[A-Z]{3}$');
  end if;
end
$$;

create index if not exists payments_link_status_created_idx
  on public.payments (payment_link_id, status, created_at desc);
create index if not exists payments_link_currency_idx
  on public.payments (payment_link_id, currency);
create index if not exists payments_fx_quote_idx
  on public.payments (fx_quote_id);

comment on column public.payments.base_amount_minor is
  'Original payment-link amount at checkout. Never rewritten when the link is edited.';
comment on column public.payments.fx_quote_id is
  'Server-locked FX quote used to convert the original amount into the charged currency.';

-- ---------------------------------------------------------------------------
-- RLS: all new financial tables are server-only
-- ---------------------------------------------------------------------------
alter table public.exchange_rate_snapshots enable row level security;
alter table public.fx_quotes enable row level security;

revoke all on public.exchange_rate_snapshots from anon, authenticated;
revoke all on public.fx_quotes from anon, authenticated;

grant select, insert, update, delete on public.exchange_rate_snapshots to service_role;
grant select, insert, update, delete on public.fx_quotes to service_role;

-- No client policies: only the backend service role reads or writes these rows.
