-- SHONAX per-payment-link stats aggregation.
--
-- Why this migration is necessary:
-- The Payment Links overview needs success/pending/failed counts and collected
-- totals for the links on the current page. Loading every payment row into the
-- application to count them grows with a merchant's payment history and can
-- transfer thousands of rows per page view. PostgREST cannot GROUP BY here, so
-- the aggregation runs in Postgres and returns at most one row per
-- link/status/currency.
--
-- The function is service-role only. The backend authenticates the merchant and
-- passes its verified owner id; browser clients can never call it.
--
-- The backend keeps a row-based fallback for databases where this migration
-- has not been applied yet, so deploying the code first cannot break the page.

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
    coalesce(sum(p.amount_minor), 0)::bigint as amount_minor,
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
