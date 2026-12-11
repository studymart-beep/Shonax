-- SHONAX payment platform
-- Customers, links, payments, provider events, commissions, settlements,
-- refunds, disputes, compliance records and owner-scoped RLS.
--
-- Financial writes are performed only by the backend service role. Clients
-- receive SELECT privileges scoped by RLS and can never write a successful
-- payment status.

-- ---------------------------------------------------------------------------
-- Customers (owner-scoped records derived from guest checkout)
-- ---------------------------------------------------------------------------
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  email text,
  phone text,
  payments_count integer not null default 0 check (payments_count >= 0),
  total_paid_minor bigint not null default 0 check (total_paid_minor >= 0),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists customers_owner_created_idx
  on public.customers (owner_id, created_at desc);
create unique index if not exists customers_owner_email_unique_idx
  on public.customers (owner_id, lower(email))
  where email is not null;

-- ---------------------------------------------------------------------------
-- Payment links
-- ---------------------------------------------------------------------------
create table if not exists public.payment_links (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  code text not null unique check (code ~ '^[A-Za-z0-9_-]{3,80}$'),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  description text,
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  status text not null default 'active' check (status in ('active', 'disabled')),
  custom_fields jsonb not null default '[]'::jsonb,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists payment_links_owner_created_idx
  on public.payment_links (owner_id, created_at desc);
create index if not exists payment_links_owner_status_idx
  on public.payment_links (owner_id, status);

-- ---------------------------------------------------------------------------
-- Payments / verified transactions
-- ---------------------------------------------------------------------------
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  payment_link_id uuid references public.payment_links (id) on delete set null,
  customer_id uuid references public.customers (id) on delete set null,
  reference text not null unique check (char_length(reference) between 8 and 80),
  provider text not null default 'none',
  provider_payment_id text,
  provider_status text,
  provider_checkout_url text,
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  status text not null default 'pending' check (
    status in (
      'pending',
      'processing',
      'requires_action',
      'successful',
      'failed',
      'cancelled',
      'refunded',
      'partially_refunded',
      'disputed'
    )
  ),
  customer_name text,
  customer_email text,
  customer_phone text,
  description text not null default '',
  idempotency_key text,
  metadata jsonb not null default '{}'::jsonb,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists payments_owner_created_idx
  on public.payments (owner_id, created_at desc);
create index if not exists payments_owner_status_idx
  on public.payments (owner_id, status);
create index if not exists payments_owner_currency_created_idx
  on public.payments (owner_id, currency, created_at desc);
create index if not exists payments_payment_link_idx
  on public.payments (payment_link_id);
create index if not exists payments_customer_idx
  on public.payments (customer_id);
create unique index if not exists payments_owner_idempotency_unique_idx
  on public.payments (owner_id, idempotency_key)
  where idempotency_key is not null;
create unique index if not exists payments_provider_payment_unique_idx
  on public.payments (provider, provider_payment_id)
  where provider_payment_id is not null;

comment on column public.payments.status is
  'Only the backend service role may change status, and only after provider verification or an authenticated webhook.';

-- ---------------------------------------------------------------------------
-- Payment provider events (kept separate from financial transactions)
-- ---------------------------------------------------------------------------
create table if not exists public.payment_provider_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  provider_event_id text not null,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  signature_verified boolean not null default false,
  processed_at timestamptz,
  processing_error text,
  received_at timestamptz not null default now(),
  unique (provider, provider_event_id)
);

create index if not exists payment_provider_events_received_idx
  on public.payment_provider_events (received_at desc);
create index if not exists payment_provider_events_type_idx
  on public.payment_provider_events (provider, event_type);

comment on table public.payment_provider_events is
  'Raw provider webhook events. These are not financial transactions and never establish revenue on their own.';

-- ---------------------------------------------------------------------------
-- Platform commissions
-- ---------------------------------------------------------------------------
create table if not exists public.platform_commissions (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null unique references public.payments (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  rate_bps integer not null check (rate_bps between 0 and 10000),
  amount_minor bigint not null check (amount_minor >= 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  status text not null default 'accrued'
    check (status in ('accrued', 'invoiced', 'collected', 'waived')),
  created_at timestamptz not null default now()
);

create index if not exists platform_commissions_owner_created_idx
  on public.platform_commissions (owner_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Payouts / settlements
-- ---------------------------------------------------------------------------
create table if not exists public.payouts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  reference text not null unique,
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'paid', 'failed', 'cancelled')),
  provider text,
  provider_payout_id text,
  period_start timestamptz,
  period_end timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists payouts_owner_created_idx
  on public.payouts (owner_id, created_at desc);
create unique index if not exists payouts_provider_reference_unique_idx
  on public.payouts (provider, provider_payout_id)
  where provider_payout_id is not null;

create table if not exists public.payout_items (
  id uuid primary key default gen_random_uuid(),
  payout_id uuid not null references public.payouts (id) on delete cascade,
  payment_id uuid not null unique references public.payments (id) on delete cascade,
  amount_minor bigint not null check (amount_minor > 0),
  created_at timestamptz not null default now()
);

create index if not exists payout_items_payout_idx
  on public.payout_items (payout_id);

-- ---------------------------------------------------------------------------
-- Refunds
-- ---------------------------------------------------------------------------
create table if not exists public.refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  status text not null default 'pending'
    check (status in ('pending', 'succeeded', 'failed', 'cancelled')),
  reason text,
  provider_refund_id text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists refunds_payment_idx
  on public.refunds (payment_id);
create index if not exists refunds_owner_created_idx
  on public.refunds (owner_id, created_at desc);
create unique index if not exists refunds_provider_unique_idx
  on public.refunds (provider_refund_id)
  where provider_refund_id is not null;

-- ---------------------------------------------------------------------------
-- Disputes
-- ---------------------------------------------------------------------------
create table if not exists public.disputes (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null unique references public.payments (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'open'
    check (status in ('open', 'under_review', 'won', 'lost', 'closed')),
  reason text,
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  opened_at timestamptz not null default now(),
  resolved_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists disputes_owner_created_idx
  on public.disputes (owner_id, created_at desc);
create index if not exists disputes_status_idx
  on public.disputes (status);

-- ---------------------------------------------------------------------------
-- Compliance records
-- ---------------------------------------------------------------------------
create table if not exists public.compliance_records (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users (id) on delete set null,
  record_type text not null,
  status text not null default 'pending',
  reference text,
  notes text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists compliance_records_owner_created_idx
  on public.compliance_records (owner_id, created_at desc);
create index if not exists compliance_records_type_idx
  on public.compliance_records (record_type, status);

-- ---------------------------------------------------------------------------
-- RLS: owner reads only, no client writes
-- ---------------------------------------------------------------------------
alter table public.customers enable row level security;
alter table public.payment_links enable row level security;
alter table public.payments enable row level security;
alter table public.payment_provider_events enable row level security;
alter table public.platform_commissions enable row level security;
alter table public.payouts enable row level security;
alter table public.payout_items enable row level security;
alter table public.refunds enable row level security;
alter table public.disputes enable row level security;
alter table public.compliance_records enable row level security;

revoke all on public.customers from anon, authenticated;
revoke all on public.payment_links from anon, authenticated;
revoke all on public.payments from anon, authenticated;
revoke all on public.payment_provider_events from anon, authenticated;
revoke all on public.platform_commissions from anon, authenticated;
revoke all on public.payouts from anon, authenticated;
revoke all on public.payout_items from anon, authenticated;
revoke all on public.refunds from anon, authenticated;
revoke all on public.disputes from anon, authenticated;
revoke all on public.compliance_records from anon, authenticated;

grant select, insert, update, delete on public.customers to service_role;
grant select, insert, update, delete on public.payment_links to service_role;
grant select, insert, update, delete on public.payments to service_role;
grant select, insert, update, delete on public.payment_provider_events to service_role;
grant select, insert, update, delete on public.platform_commissions to service_role;
grant select, insert, update, delete on public.payouts to service_role;
grant select, insert, update, delete on public.payout_items to service_role;
grant select, insert, update, delete on public.refunds to service_role;
grant select, insert, update, delete on public.disputes to service_role;
grant select, insert, update, delete on public.compliance_records to service_role;

grant select on public.customers to authenticated;
grant select on public.payment_links to authenticated;
grant select on public.payments to authenticated;
grant select on public.platform_commissions to authenticated;
grant select on public.payouts to authenticated;
grant select on public.payout_items to authenticated;
grant select on public.refunds to authenticated;
grant select on public.disputes to authenticated;
grant select on public.compliance_records to authenticated;

drop policy if exists "Owners can view own customers" on public.customers;
create policy "Owners can view own customers"
  on public.customers for select to authenticated
  using (auth.uid() = owner_id);

drop policy if exists "Owners can view own payment links" on public.payment_links;
create policy "Owners can view own payment links"
  on public.payment_links for select to authenticated
  using (auth.uid() = owner_id);

drop policy if exists "Owners can view own payments" on public.payments;
create policy "Owners can view own payments"
  on public.payments for select to authenticated
  using (auth.uid() = owner_id);

drop policy if exists "Owners can view own commissions" on public.platform_commissions;
create policy "Owners can view own commissions"
  on public.platform_commissions for select to authenticated
  using (auth.uid() = owner_id);

drop policy if exists "Owners can view own payouts" on public.payouts;
create policy "Owners can view own payouts"
  on public.payouts for select to authenticated
  using (auth.uid() = owner_id);

drop policy if exists "Owners can view own payout items" on public.payout_items;
create policy "Owners can view own payout items"
  on public.payout_items for select to authenticated
  using (
    exists (
      select 1 from public.payouts p
      where p.id = payout_id and p.owner_id = auth.uid()
    )
  );

drop policy if exists "Owners can view own refunds" on public.refunds;
create policy "Owners can view own refunds"
  on public.refunds for select to authenticated
  using (auth.uid() = owner_id);

drop policy if exists "Owners can view own disputes" on public.disputes;
create policy "Owners can view own disputes"
  on public.disputes for select to authenticated
  using (auth.uid() = owner_id);

drop policy if exists "Owners can view own compliance records" on public.compliance_records;
create policy "Owners can view own compliance records"
  on public.compliance_records for select to authenticated
  using (auth.uid() = owner_id);

-- No SELECT grants or policies for payment_provider_events or audit_logs.
-- Those tables are visible only to the backend service role.

-- ---------------------------------------------------------------------------
-- Updated-at triggers
-- ---------------------------------------------------------------------------
drop trigger if exists set_customers_updated_at on public.customers;
create trigger set_customers_updated_at
  before update on public.customers
  for each row execute function public.set_updated_at();

drop trigger if exists set_payment_links_updated_at on public.payment_links;
create trigger set_payment_links_updated_at
  before update on public.payment_links
  for each row execute function public.set_updated_at();

drop trigger if exists set_payments_updated_at on public.payments;
create trigger set_payments_updated_at
  before update on public.payments
  for each row execute function public.set_updated_at();

drop trigger if exists set_payouts_updated_at on public.payouts;
create trigger set_payouts_updated_at
  before update on public.payouts
  for each row execute function public.set_updated_at();

drop trigger if exists set_refunds_updated_at on public.refunds;
create trigger set_refunds_updated_at
  before update on public.refunds
  for each row execute function public.set_updated_at();

drop trigger if exists set_disputes_updated_at on public.disputes;
create trigger set_disputes_updated_at
  before update on public.disputes
  for each row execute function public.set_updated_at();

drop trigger if exists set_compliance_records_updated_at on public.compliance_records;
create trigger set_compliance_records_updated_at
  before update on public.compliance_records
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Customer aggregates are driven by verified payment status transitions
-- ---------------------------------------------------------------------------
create or replace function public.apply_payment_customer_totals()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.customer_id is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status = 'successful' then
      update public.customers
      set payments_count = payments_count + 1,
          total_paid_minor = total_paid_minor + new.amount_minor,
          currency = new.currency,
          updated_at = now()
      where id = new.customer_id and owner_id = new.owner_id;
    end if;
    return new;
  end if;

  if old.status is distinct from 'successful' and new.status = 'successful' then
    update public.customers
    set payments_count = payments_count + 1,
        total_paid_minor = total_paid_minor + new.amount_minor,
        currency = new.currency,
        updated_at = now()
    where id = new.customer_id and owner_id = new.owner_id;
  elsif old.status = 'successful' and new.status is distinct from 'successful' then
    update public.customers
    set payments_count = greatest(0, payments_count - 1),
        total_paid_minor = greatest(0, total_paid_minor - old.amount_minor),
        updated_at = now()
    where id = new.customer_id and owner_id = new.owner_id;
  end if;

  return new;
end;
$$;

revoke all on function public.apply_payment_customer_totals()
  from public, anon, authenticated;

drop trigger if exists apply_payment_customer_totals on public.payments;
create trigger apply_payment_customer_totals
  after insert or update of status on public.payments
  for each row execute function public.apply_payment_customer_totals();

-- ---------------------------------------------------------------------------
-- Server-only aggregate functions
-- ---------------------------------------------------------------------------
create or replace function public.get_owner_dashboard_summary(
  p_owner_id uuid,
  p_currency text
)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with scoped as (
    select * from public.payments
    where owner_id = p_owner_id
      and currency = upper(p_currency)
  )
  select jsonb_build_object(
    'currency', upper(p_currency),
    'revenueMinor', coalesce((select sum(amount_minor) from scoped where status = 'successful'), 0),
    'successfulCount', (select count(*) from scoped where status = 'successful'),
    'pendingCount', (
      select count(*) from scoped
      where status in ('pending', 'processing', 'requires_action')
    ),
    'failedCount', (
      select count(*) from scoped
      where status in ('failed', 'cancelled')
    ),
    'activeLinkCount', (
      select count(*) from public.payment_links
      where owner_id = p_owner_id
        and status = 'active'
        and (expires_at is null or expires_at > now())
    )
  );
$$;

revoke all on function public.get_owner_dashboard_summary(uuid, text)
  from public, anon, authenticated;
grant execute on function public.get_owner_dashboard_summary(uuid, text)
  to service_role;

create or replace function public.get_owner_revenue_series(
  p_owner_id uuid,
  p_currency text,
  p_range text
)
returns table (period_start timestamptz, amount_minor bigint)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_start timestamptz;
  v_end timestamptz;
  v_step interval;
begin
  if p_range = 'daily' then
    v_start := date_trunc('day', now()) - interval '29 days';
    v_end := date_trunc('day', now());
    v_step := interval '1 day';
  elsif p_range = 'weekly' then
    v_start := date_trunc('week', now()) - interval '11 weeks';
    v_end := date_trunc('week', now());
    v_step := interval '1 week';
  elsif p_range = 'monthly' then
    v_start := date_trunc('month', now()) - interval '11 months';
    v_end := date_trunc('month', now());
    v_step := interval '1 month';
  else
    raise exception 'Unsupported revenue range: %', p_range;
  end if;

  return query
  with buckets as (
    select generate_series(v_start, v_end, v_step) as bucket_start
  )
  select b.bucket_start,
         coalesce(sum(p.amount_minor), 0)::bigint
  from buckets b
  left join public.payments p
    on p.owner_id = p_owner_id
   and p.currency = upper(p_currency)
   and p.status = 'successful'
   and p.created_at >= b.bucket_start
   and p.created_at < b.bucket_start + v_step
  group by b.bucket_start
  order by b.bucket_start;
end;
$$;

revoke all on function public.get_owner_revenue_series(uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.get_owner_revenue_series(uuid, text, text)
  to service_role;

create or replace function public.get_owner_report_summary(
  p_owner_id uuid,
  p_currency text,
  p_from timestamptz,
  p_to timestamptz
)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with scoped as (
    select * from public.payments
    where owner_id = p_owner_id
      and currency = upper(p_currency)
      and created_at >= p_from
      and created_at <= p_to
  ),
  gross as (
    select coalesce(sum(amount_minor), 0)::bigint as amount
    from scoped where status = 'successful'
  ),
  commission as (
    select coalesce(sum(c.amount_minor), 0)::bigint as amount
    from public.platform_commissions c
    join public.payments p on p.id = c.payment_id
    where c.owner_id = p_owner_id
      and c.currency = upper(p_currency)
      and c.status <> 'waived'
      and p.created_at >= p_from
      and p.created_at <= p_to
  ),
  refunded as (
    select coalesce(sum(r.amount_minor), 0)::bigint as amount
    from public.refunds r
    where r.owner_id = p_owner_id
      and r.currency = upper(p_currency)
      and r.status = 'succeeded'
      and r.created_at >= p_from
      and r.created_at <= p_to
  )
  select jsonb_build_object(
    'currency', upper(p_currency),
    'grossMinor', (select amount from gross),
    'commissionMinor', (select amount from commission),
    'refundedMinor', (select amount from refunded),
    'netMinor', (
      (select amount from gross)
      - (select amount from commission)
      - (select amount from refunded)
    ),
    'successfulCount', (select count(*) from scoped where status = 'successful')
  );
$$;

revoke all on function public.get_owner_report_summary(uuid, text, timestamptz, timestamptz)
  from public, anon, authenticated;
grant execute on function public.get_owner_report_summary(uuid, text, timestamptz, timestamptz)
  to service_role;

create or replace function public.get_admin_overview(p_currency text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'users', (select count(*) from public.profiles),
    'activePaymentLinks', (
      select count(*) from public.payment_links
      where status = 'active' and (expires_at is null or expires_at > now())
    ),
    'successfulPayments', (
      select count(*) from public.payments
      where currency = upper(p_currency) and status = 'successful'
    ),
    'grossVolumeMinor', (
      select coalesce(sum(amount_minor), 0) from public.payments
      where currency = upper(p_currency) and status = 'successful'
    ),
    'currency', upper(p_currency),
    'pendingPayouts', (
      select count(*) from public.payouts
      where status in ('pending', 'processing')
    ),
    'openDisputes', (
      select count(*) from public.disputes
      where status in ('open', 'under_review')
    )
  );
$$;

revoke all on function public.get_admin_overview(text)
  from public, anon, authenticated;
grant execute on function public.get_admin_overview(text)
  to service_role;
