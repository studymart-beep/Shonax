-- SHONAX admin console aggregates.
--
-- Why this migration is necessary:
-- The administrator console needs platform-wide, currency-aware financial
-- totals and per-page merchant / payment-link aggregates. PostgREST cannot
-- GROUP BY, and loading every payment row into the application would silently
-- truncate at the API row limit. These functions return at most one row per
-- owner / link / currency, so totals stay exact at any volume.
--
-- These functions are service-role only. The backend authenticates the
-- administrator and enforces public.user_roles before calling them; browser
-- clients can never execute them.
--
-- Additive only: no table, column or existing function is dropped or changed.

-- ---------------------------------------------------------------------------
-- Platform financial summary (one currency)
-- ---------------------------------------------------------------------------
create or replace function public.admin_financial_summary(p_currency text)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  with currency_payments as (
    select p.id, p.amount_minor, p.status
    from public.payments p
    where p.currency = upper(p_currency)
  ),
  collected_payments as (
    select *
    from currency_payments
    where status in ('successful', 'partially_refunded', 'refunded')
  ),
  payment_refunds as (
    select r.payment_id, sum(r.amount_minor)::bigint as refunded_minor
    from public.refunds r
    join collected_payments cp on cp.id = r.payment_id
    where r.status = 'succeeded'
    group by r.payment_id
  ),
  collected as (
    select
      coalesce(sum(cp.amount_minor), 0)::bigint as gross_minor,
      coalesce(sum(coalesce(pr.refunded_minor, 0)), 0)::bigint as refunded_minor,
      coalesce(
        sum(greatest(cp.amount_minor - coalesce(pr.refunded_minor, 0), 0)),
        0
      )::bigint as net_minor
    from collected_payments cp
    left join payment_refunds pr on pr.payment_id = cp.id
  )
  select jsonb_build_object(
    'currency', upper(p_currency),
    'merchantsTotal', (
      select count(*)
      from public.profiles p
      where not exists (
        select 1 from public.user_roles ur
        where ur.user_id = p.id and ur.role = 'admin'
      )
    ),
    'paymentLinksTotal', (select count(*) from public.payment_links),
    'merchantGrossMinor', (select gross_minor from collected),
    'merchantRefundedMinor', (select refunded_minor from collected),
    'merchantNetMinor', (select net_minor from collected),
    'commissionAccruedMinor', (
      select coalesce(sum(amount_minor), 0)
      from public.platform_commissions
      where currency = upper(p_currency) and status in ('accrued', 'invoiced')
    ),
    'commissionSettledMinor', (
      select coalesce(sum(amount_minor), 0)
      from public.platform_commissions
      where currency = upper(p_currency) and status = 'collected'
    ),
    'commissionWaivedMinor', (
      select coalesce(sum(amount_minor), 0)
      from public.platform_commissions
      where currency = upper(p_currency) and status = 'waived'
    ),
    'settlementsPendingMinor', (
      select coalesce(sum(amount_minor), 0)
      from public.payouts
      where currency = upper(p_currency) and status in ('pending', 'processing')
    ),
    'settlementsPendingCount', (
      select count(*)
      from public.payouts
      where currency = upper(p_currency) and status in ('pending', 'processing')
    ),
    'settlementsPaidMinor', (
      select coalesce(sum(amount_minor), 0)
      from public.payouts
      where currency = upper(p_currency) and status = 'paid'
    ),
    'settlementsPaidCount', (
      select count(*)
      from public.payouts
      where currency = upper(p_currency) and status = 'paid'
    ),
    'refundsSucceededMinor', (
      select coalesce(sum(amount_minor), 0)
      from public.refunds
      where currency = upper(p_currency) and status = 'succeeded'
    ),
    'disputesOpenMinor', (
      select coalesce(sum(amount_minor), 0)
      from public.disputes
      where currency = upper(p_currency) and status in ('open', 'under_review')
    ),
    'disputesOpenCount', (
      select count(*)
      from public.disputes
      where currency = upper(p_currency) and status in ('open', 'under_review')
    )
  );
$$;

revoke all on function public.admin_financial_summary(text)
  from public, anon, authenticated;
grant execute on function public.admin_financial_summary(text) to service_role;

-- ---------------------------------------------------------------------------
-- Per-merchant totals for a page of merchants
-- ---------------------------------------------------------------------------
create or replace function public.admin_merchant_totals(p_owner_ids uuid[])
returns table (
  owner_id uuid,
  links_count bigint,
  successful_payments bigint,
  pending_payments bigint,
  failed_payments bigint,
  refunded_payments bigint,
  disputed_payments bigint,
  collected jsonb,
  last_payment_at timestamptz
)
language sql
stable
security invoker
set search_path = public
as $$
  with owners as (
    select unnest(p_owner_ids) as owner_id
  ),
  links as (
    select pl.owner_id, count(*)::bigint as links_count
    from public.payment_links pl
    where pl.owner_id = any(p_owner_ids)
    group by pl.owner_id
  ),
  payments as (
    select p.id, p.owner_id, p.status, p.currency, p.amount_minor, p.created_at
    from public.payments p
    where p.owner_id = any(p_owner_ids)
  ),
  refund_totals as (
    select r.payment_id, sum(r.amount_minor)::bigint as refunded_minor
    from public.refunds r
    join payments p on p.id = r.payment_id
    where r.status = 'succeeded'
    group by r.payment_id
  ),
  per_payment as (
    select
      p.owner_id,
      p.currency,
      case
        when p.status in ('successful', 'partially_refunded', 'refunded')
          then p.amount_minor
        else 0
      end as gross_minor,
      case
        when p.status in ('successful', 'partially_refunded', 'refunded')
          then coalesce(rt.refunded_minor, 0)
        else 0
      end as refunded_minor,
      case
        when p.status in ('successful', 'partially_refunded', 'refunded')
          then greatest(p.amount_minor - coalesce(rt.refunded_minor, 0), 0)
        else 0
      end as net_minor
    from payments p
    left join refund_totals rt on rt.payment_id = p.id
  ),
  per_currency as (
    select
      owner_id,
      currency,
      sum(gross_minor)::bigint as gross_minor,
      sum(refunded_minor)::bigint as refunded_minor,
      sum(net_minor)::bigint as net_minor
    from per_payment
    group by owner_id, currency
  ),
  collections as (
    select
      owner_id,
      jsonb_agg(
        jsonb_build_object(
          'currency', currency,
          'grossMinor', gross_minor,
          'refundedMinor', refunded_minor,
          'netMinor', net_minor
        )
        order by currency
      ) as collected
    from per_currency
    group by owner_id
  )
  select
    o.owner_id,
    coalesce(l.links_count, 0),
    (
      select count(*) from payments p
      where p.owner_id = o.owner_id
        and p.status in ('successful', 'partially_refunded', 'refunded')
    )::bigint,
    (
      select count(*) from payments p
      where p.owner_id = o.owner_id
        and p.status in ('pending', 'processing', 'requires_action')
    )::bigint,
    (
      select count(*) from payments p
      where p.owner_id = o.owner_id
        and p.status in ('failed', 'cancelled')
    )::bigint,
    (
      select count(*) from payments p
      where p.owner_id = o.owner_id
        and p.status in ('refunded', 'partially_refunded')
    )::bigint,
    (
      select count(*) from payments p
      where p.owner_id = o.owner_id and p.status = 'disputed'
    )::bigint,
    coalesce(c.collected, '[]'::jsonb),
    (select max(p.created_at) from payments p where p.owner_id = o.owner_id)
  from owners o
  left join links l on l.owner_id = o.owner_id
  left join collections c on c.owner_id = o.owner_id;
$$;

revoke all on function public.admin_merchant_totals(uuid[])
  from public, anon, authenticated;
grant execute on function public.admin_merchant_totals(uuid[]) to service_role;

-- ---------------------------------------------------------------------------
-- Per-payment-link totals for a page of links
-- ---------------------------------------------------------------------------
create or replace function public.admin_payment_link_stats(p_link_ids uuid[])
returns table (
  payment_link_id uuid,
  successful_payments bigint,
  pending_payments bigint,
  failed_payments bigint,
  refunded_payments bigint,
  collected jsonb,
  last_payment_at timestamptz
)
language sql
stable
security invoker
set search_path = public
as $$
  with links as (
    select unnest(p_link_ids) as payment_link_id
  ),
  payments as (
    select p.id, p.payment_link_id, p.status, p.currency, p.amount_minor, p.created_at
    from public.payments p
    where p.payment_link_id = any(p_link_ids)
  ),
  refund_totals as (
    select r.payment_id, sum(r.amount_minor)::bigint as refunded_minor
    from public.refunds r
    join payments p on p.id = r.payment_id
    where r.status = 'succeeded'
    group by r.payment_id
  ),
  per_payment as (
    select
      p.payment_link_id,
      p.currency,
      case
        when p.status in ('successful', 'partially_refunded', 'refunded')
          then p.amount_minor
        else 0
      end as gross_minor,
      case
        when p.status in ('successful', 'partially_refunded', 'refunded')
          then coalesce(rt.refunded_minor, 0)
        else 0
      end as refunded_minor,
      case
        when p.status in ('successful', 'partially_refunded', 'refunded')
          then greatest(p.amount_minor - coalesce(rt.refunded_minor, 0), 0)
        else 0
      end as net_minor
    from payments p
    left join refund_totals rt on rt.payment_id = p.id
  ),
  per_currency as (
    select
      payment_link_id,
      currency,
      sum(gross_minor)::bigint as gross_minor,
      sum(refunded_minor)::bigint as refunded_minor,
      sum(net_minor)::bigint as net_minor
    from per_payment
    group by payment_link_id, currency
  ),
  collections as (
    select
      payment_link_id,
      jsonb_agg(
        jsonb_build_object(
          'currency', currency,
          'grossMinor', gross_minor,
          'refundedMinor', refunded_minor,
          'netMinor', net_minor
        )
        order by currency
      ) as collected
    from per_currency
    group by payment_link_id
  )
  select
    l.payment_link_id,
    (
      select count(*) from payments p
      where p.payment_link_id = l.payment_link_id
        and p.status in ('successful', 'partially_refunded', 'refunded')
    )::bigint,
    (
      select count(*) from payments p
      where p.payment_link_id = l.payment_link_id
        and p.status in ('pending', 'processing', 'requires_action')
    )::bigint,
    (
      select count(*) from payments p
      where p.payment_link_id = l.payment_link_id
        and p.status in ('failed', 'cancelled')
    )::bigint,
    (
      select count(*) from payments p
      where p.payment_link_id = l.payment_link_id
        and p.status in ('refunded', 'partially_refunded')
    )::bigint,
    coalesce(c.collected, '[]'::jsonb),
    (
      select max(p.created_at) from payments p
      where p.payment_link_id = l.payment_link_id
    )
  from links l
  left join collections c on c.payment_link_id = l.payment_link_id;
$$;

revoke all on function public.admin_payment_link_stats(uuid[])
  from public, anon, authenticated;
grant execute on function public.admin_payment_link_stats(uuid[]) to service_role;
