-- Financial integrity: fee pass-through, refund/dispute reconciliation ledger.
--
-- Safety: this migration is additive only. It never drops, truncates or
-- rewrites an existing table, and it never overwrites an existing value:
--   * New payment columns are nullable (no constant default is written).
--   * Existing payments keep net_amount_minor = NULL, which readers treat as
--     "amount_minor is the merchant amount".
--   * No existing row is backfilled from an estimate.
--
-- Apply through Supabase migrations. This file is not executed by the app.

-- ---------------------------------------------------------------------------
-- Payments: merchant amount and the provider's actual fee evidence
--
-- amount_minor remains the amount SHONAX sends to Paystack, i.e. the
-- merchant's requested amount. When the Paystack account passes fees to the
-- customer, Paystack adds its fee on top at checkout; that fee is recorded
-- here from verification and is never added to amount_minor.
-- ---------------------------------------------------------------------------
alter table public.payments
  -- Merchant transaction value (the amount the 1% commission and the 99%
  -- settlement share are calculated from). NULL on historical rows means
  -- amount_minor.
  add column if not exists net_amount_minor bigint,
  -- Fee-inclusive total the customer actually paid, as reported by the
  -- provider at verification.
  add column if not exists provider_charged_minor bigint,
  -- Actual fee reported by the provider at verification. Kept separate from
  -- SHONAX commission and from the merchant amount.
  add column if not exists provider_fee_minor bigint,
  -- Snapshot of the split rate used at initialization. Paystack executes the
  -- split with this value, so the ledger must accrue from the same value.
  add column if not exists commission_rate_bps integer;

comment on column public.payments.net_amount_minor is
  'Merchant transaction value. NULL on historical rows means amount_minor.';
comment on column public.payments.provider_charged_minor is
  'Fee-inclusive total the customer paid, from provider verification. Never merchant revenue.';
comment on column public.payments.provider_fee_minor is
  'Actual fee reported by the payment provider at verification (reconciliation evidence). Never SHONAX commission.';

-- ---------------------------------------------------------------------------
-- Refunds: the merchant-supplied provider reference
-- ---------------------------------------------------------------------------
alter table public.refunds
  add column if not exists provider_refund_reference text;

create unique index if not exists refunds_provider_reference_unique_idx
  on public.refunds (provider_refund_reference)
  where provider_refund_reference is not null;

-- ---------------------------------------------------------------------------
-- Disputes: stable provider identifier (the numeric Paystack dispute id)
-- ---------------------------------------------------------------------------
alter table public.disputes
  add column if not exists provider_dispute_id text,
  add column if not exists resolution text;

create unique index if not exists disputes_provider_unique_idx
  on public.disputes (provider_dispute_id)
  where provider_dispute_id is not null;

-- ---------------------------------------------------------------------------
-- Notification deliveries: the action link belongs to the email
--
-- Buyer payment emails must open the buyer's payment result page, not the
-- merchant notification centre. Persisting the link with the delivery keeps
-- that true across retries.
-- ---------------------------------------------------------------------------
alter table public.notification_deliveries
  add column if not exists action_url text,
  add column if not exists action_label text;

-- ---------------------------------------------------------------------------
-- Append-only financial adjustments
--
-- Original payments, commissions, refunds, disputes and settlements are
-- never edited in place. Every reversal/correction is a new row here.
--
-- amount_minor is signed from the party's perspective:
--   positive = the party is owed / credited more
--   negative = the party's balance is debited / reversed
--
-- adjustment_key is deterministic, so replaying a webhook can never apply
-- the same adjustment twice.
-- ---------------------------------------------------------------------------
create table if not exists public.financial_adjustments (
  id uuid primary key default gen_random_uuid(),
  adjustment_key text not null unique,
  payment_id uuid not null references public.payments (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  refund_id uuid references public.refunds (id) on delete set null,
  dispute_id uuid references public.disputes (id) on delete set null,
  kind text not null check (
    kind in (
      'refund',
      'dispute_hold',
      'dispute_reversal',
      'dispute_loss',
      'processing_fee_variance'
    )
  ),
  party text not null check (party in ('merchant', 'platform')),
  amount_minor bigint not null,
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  -- pending: provider outcome not final (a dispute hold).
  -- applied: final; the amount stands.
  -- reversed: final; the pending hold was returned.
  status text not null default 'applied'
    check (status in ('pending', 'applied', 'reversed')),
  provider_reference text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists financial_adjustments_payment_idx
  on public.financial_adjustments (payment_id, created_at desc);
create index if not exists financial_adjustments_owner_idx
  on public.financial_adjustments (owner_id, created_at desc);
create index if not exists financial_adjustments_status_idx
  on public.financial_adjustments (status);

alter table public.financial_adjustments enable row level security;
revoke all on public.financial_adjustments from anon, authenticated;
grant select, insert, update, delete on public.financial_adjustments to service_role;
grant select on public.financial_adjustments to authenticated;

drop policy if exists "Owners can view own financial adjustments"
  on public.financial_adjustments;
create policy "Owners can view own financial adjustments"
  on public.financial_adjustments for select to authenticated
  using (auth.uid() = owner_id);

drop trigger if exists set_financial_adjustments_updated_at
  on public.financial_adjustments;
create trigger set_financial_adjustments_updated_at
  before update on public.financial_adjustments
  for each row execute function public.set_updated_at();

comment on table public.financial_adjustments is
  'Append-only reversal/adjustment ledger for refunds, disputes and fee variance. Original financial rows are never modified.';

-- ---------------------------------------------------------------------------
-- Merchant-facing aggregates use the merchant amount, not the customer fee
--
-- payments.amount_minor is what the buyer was charged (merchant amount +
-- processing fee). Every figure that describes the MERCHANT'S money must use
-- coalesce(net_amount_minor, amount_minor). Historical rows have no fee and
-- coalesce to their original amount, so their numbers do not change.
-- Signatures and return types are unchanged: create or replace only.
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
    select
      p.*,
      coalesce(p.net_amount_minor, p.amount_minor) as merchant_amount_minor
    from public.payments p
    where p.owner_id = p_owner_id
      and p.currency = upper(p_currency)
  ),
  commission_by_payment as (
    select c.payment_id, sum(c.amount_minor) as amount
    from public.platform_commissions c
    join scoped s on s.id = c.payment_id
    where c.status <> 'waived'
    group by c.payment_id
  ),
  successful as (
    select
      s.merchant_amount_minor,
      coalesce(
        cbp.amount,
        floor(s.merchant_amount_minor * coalesce(s.commission_rate_bps, 100) / 10000)
      ) as commission
    from scoped s
    left join commission_by_payment cbp on cbp.payment_id = s.id
    where s.status = 'successful'
  )
  select jsonb_build_object(
    'currency', upper(p_currency),
    -- Merchant earnings: the 99% allocation, never the 1% commission.
    'revenueMinor', coalesce((select sum(merchant_amount_minor - commission) from successful), 0),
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
  ),
  commission_by_payment as (
    select c.payment_id, sum(c.amount_minor) as amount
    from public.platform_commissions c
    join public.payments cp on cp.id = c.payment_id
    where cp.owner_id = p_owner_id
      and cp.currency = upper(p_currency)
      and c.status <> 'waived'
    group by c.payment_id
  )
  select b.bucket_start,
         coalesce(sum(
           coalesce(p.net_amount_minor, p.amount_minor)
           - coalesce(
               cbp.amount,
               floor(
                 coalesce(p.net_amount_minor, p.amount_minor)
                 * coalesce(p.commission_rate_bps, 100) / 10000
               )
             )
         ), 0)::bigint
  from buckets b
  left join public.payments p
    on p.owner_id = p_owner_id
   and p.currency = upper(p_currency)
   and p.status = 'successful'
   and p.created_at >= b.bucket_start
   and p.created_at < b.bucket_start + v_step
  left join commission_by_payment cbp on cbp.payment_id = p.id
  group by b.bucket_start
  order by b.bucket_start;
end;
$$;

revoke all on function public.get_owner_revenue_series(uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.get_owner_revenue_series(uuid, text, text)
  to service_role;

create or replace function public.payment_link_summary(p_owner_id uuid)
returns table (
  currency text,
  successful_count bigint,
  partially_refunded_count bigint,
  refunded_count bigint,
  pending_count bigint,
  failed_count bigint,
  disputed_count bigint,
  gross_collected_minor numeric,
  refunded_minor numeric,
  net_collected_minor numeric
)
language sql
stable
security invoker
set search_path = public
as $$
  with owned_payments as (
    select
      p.id,
      p.currency,
      p.status,
      p.commission_rate_bps,
      coalesce(p.net_amount_minor, p.amount_minor) as merchant_amount_minor
    from public.payments p
    where p.owner_id = p_owner_id
      and p.payment_link_id is not null
  ),
  refund_totals as (
    select r.payment_id, sum(r.amount_minor) as refunded
    from public.refunds r
    join owned_payments op on op.id = r.payment_id
    where r.status = 'succeeded'
    group by r.payment_id
  ),
  commission_totals as (
    select c.payment_id, sum(c.amount_minor) as commission
    from public.platform_commissions c
    join owned_payments op on op.id = c.payment_id
    where c.status <> 'waived'
    group by c.payment_id
  ),
  per_payment as (
    select
      op.currency,
      op.status,
      case
        when op.status in ('successful', 'partially_refunded', 'refunded')
          then op.merchant_amount_minor
        else 0
      end as gross_amount,
      case
        when op.status in ('successful', 'partially_refunded', 'refunded')
          then coalesce(rt.refunded, 0)
        else 0
      end as refunded_amount,
      case
        when op.status in ('successful', 'partially_refunded', 'refunded')
          then greatest(
            op.merchant_amount_minor
              - coalesce(
                  ct.commission,
                  floor(op.merchant_amount_minor * coalesce(op.commission_rate_bps, 100) / 10000)
                )
              - coalesce(rt.refunded, 0),
            0
          )
        else 0
      end as net_amount
    from owned_payments op
    left join refund_totals rt on rt.payment_id = op.id
    left join commission_totals ct on ct.payment_id = op.id
  )
  select
    pp.currency,
    count(*) filter (where pp.status = 'successful')::bigint,
    count(*) filter (where pp.status = 'partially_refunded')::bigint,
    count(*) filter (where pp.status = 'refunded')::bigint,
    count(*) filter (where pp.status in ('pending', 'processing', 'requires_action'))::bigint,
    count(*) filter (where pp.status in ('failed', 'cancelled'))::bigint,
    count(*) filter (where pp.status = 'disputed')::bigint,
    coalesce(sum(pp.gross_amount), 0)::numeric,
    coalesce(sum(pp.refunded_amount), 0)::numeric,
    coalesce(sum(pp.net_amount), 0)::numeric
  from per_payment pp
  group by pp.currency
  order by pp.currency;
$$;

revoke all on function public.payment_link_summary(uuid) from public, anon, authenticated;
grant execute on function public.payment_link_summary(uuid) to service_role;

-- Report summary: gross is the merchant amount; net is the merchant's real
-- balance after commission and refund/chargeback adjustments. When a payment
-- has no adjustment rows (historical refunds) the refund is subtracted, which
-- keeps the old conservative behaviour for those rows.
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
    select
      p.*,
      coalesce(p.net_amount_minor, p.amount_minor) as merchant_amount_minor
    from public.payments p
    where p.owner_id = p_owner_id
      and p.currency = upper(p_currency)
      and p.created_at >= p_from
      and p.created_at <= p_to
  ),
  collected as (
    select * from scoped
    where status in ('successful', 'partially_refunded', 'refunded', 'disputed')
  ),
  commission as (
    select coalesce(sum(c.amount_minor), 0)::bigint as amount
    from public.platform_commissions c
    join scoped s on s.id = c.payment_id
    where c.owner_id = p_owner_id
      and c.currency = upper(p_currency)
      and c.status <> 'waived'
  ),
  commission_by_payment as (
    select c.payment_id, sum(c.amount_minor) as amount
    from public.platform_commissions c
    join scoped s on s.id = c.payment_id
    where c.status <> 'waived'
    group by c.payment_id
  ),
  refunds as (
    select coalesce(sum(r.amount_minor), 0)::bigint as amount
    from public.refunds r
    where r.owner_id = p_owner_id
      and r.currency = upper(p_currency)
      and r.status = 'succeeded'
      and r.created_at >= p_from
      and r.created_at <= p_to
  ),
  refunds_by_payment as (
    select r.payment_id, sum(r.amount_minor) as amount
    from public.refunds r
    join scoped s on s.id = r.payment_id
    where r.status = 'succeeded'
    group by r.payment_id
  ),
  adjustments_by_payment as (
    select
      a.payment_id,
      sum(case when a.party = 'merchant' then a.amount_minor else 0 end) as merchant_amount,
      count(*) filter (where a.party = 'merchant') as merchant_count
    from public.financial_adjustments a
    join scoped s on s.id = a.payment_id
    where a.status = 'applied'
    group by a.payment_id
  ),
  per_payment as (
    select
      s.merchant_amount_minor,
      coalesce(cbp.amount, 0)::bigint as commission,
      coalesce(rbp.amount, 0)::bigint as refunded,
      coalesce(abp.merchant_amount, 0)::bigint as merchant_adjustment,
      coalesce(abp.merchant_count, 0)::bigint as merchant_adjustment_count
    from collected s
    left join commission_by_payment cbp on cbp.payment_id = s.id
    left join refunds_by_payment rbp on rbp.payment_id = s.id
    left join adjustments_by_payment abp on abp.payment_id = s.id
  )
  select jsonb_build_object(
    'currency', upper(p_currency),
    'grossMinor', coalesce((select sum(merchant_amount_minor) from collected), 0),
    'commissionMinor', (select amount from commission),
    'refundedMinor', (select amount from refunds),
    'netMinor', coalesce((
      select sum(greatest(
        merchant_amount_minor
          - commission
          + merchant_adjustment
          - case when merchant_adjustment_count = 0 then refunded else 0 end,
        0
      ))
      from per_payment
    ), 0),
    'successfulCount', (select count(*) from scoped where status = 'successful')
  );
$$;

revoke all on function public.get_owner_report_summary(uuid, text, timestamptz, timestamptz)
  from public, anon, authenticated;
grant execute on function public.get_owner_report_summary(uuid, text, timestamptz, timestamptz)
  to service_role;

create or replace function public.payment_link_stats(
  p_owner_id uuid,
  p_link_ids uuid[]
)
returns table (
  payment_link_id uuid,
  status text,
  currency text,
  amount_minor bigint,
  payment_count bigint,
  last_payment_at timestamptz
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    p.payment_link_id,
    p.status,
    p.currency,
    coalesce(sum(coalesce(p.net_amount_minor, p.amount_minor)), 0)::bigint as amount_minor,
    count(*)::bigint as payment_count,
    max(p.created_at) as last_payment_at
  from public.payments p
  where p.owner_id = p_owner_id
    and p.payment_link_id = any(p_link_ids)
  group by p.payment_link_id, p.status, p.currency;
$$;

revoke all on function public.payment_link_stats(uuid, uuid[])
  from public, anon, authenticated;
grant execute on function public.payment_link_stats(uuid, uuid[])
  to service_role;
