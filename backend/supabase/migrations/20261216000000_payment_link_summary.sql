-- SHONAX payment-link summary aggregation.
--
-- Why this migration is necessary:
-- The Payment Links overview needs merchant-wide totals across every payment
-- for a merchant's links. PostgREST cannot GROUP BY payments together with a
-- refund join, and loading payment rows into the application is capped by the
-- API row limit (commonly 1,000), which silently undercounts large accounts.
-- A database-side function is therefore the only correct way to aggregate
-- without truncation.
--
-- The function is service-role only. The backend authenticates the merchant
-- and passes its verified owner id; browser clients can never call it.
--
-- Amount meanings (always per currency, never added across currencies):
--   gross_collected_minor: payments that were actually collected
--                          (successful, partially_refunded, refunded)
--   refunded_minor:        succeeded refunds for those payments
--   net_collected_minor:   gross minus refunds, floored at zero per payment,
--                          so a fully refunded payment contributes zero.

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
    select p.id, p.currency, p.status, p.amount_minor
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
  per_payment as (
    select
      op.currency,
      op.status,
      case
        when op.status in ('successful', 'partially_refunded', 'refunded')
          then op.amount_minor
        else 0
      end as gross_amount,
      case
        when op.status in ('successful', 'partially_refunded', 'refunded')
          then coalesce(rt.refunded, 0)
        else 0
      end as refunded_amount,
      case
        when op.status in ('successful', 'partially_refunded', 'refunded')
          then greatest(op.amount_minor - coalesce(rt.refunded, 0), 0)
        else 0
      end as net_amount
    from owned_payments op
    left join refund_totals rt on rt.payment_id = op.id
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
