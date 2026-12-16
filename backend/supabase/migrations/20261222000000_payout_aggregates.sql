-- SHONAX payout aggregates for the merchant Overview card and Admin Payouts.
--
-- Why this migration is necessary:
-- Payout totals must come from the settlement ledger, not from successful
-- customer payments. PostgREST cannot GROUP BY, and loading every payout row
-- into the application would truncate at the API row limit. These functions
-- aggregate in Postgres and return one row per status (and currency for the
-- merchant), so a merchant with a long payout history is still exact.
--
-- Service-role only: the backend authenticates the caller and scopes the
-- merchant by its verified owner id; browser clients can never execute them.
--
-- Additive only: no existing table, column or financial record is changed.

create or replace function public.merchant_payout_summary(p_owner_id uuid)
returns table (
  currency text,
  status text,
  amount_minor bigint,
  payout_count bigint,
  last_payout_at timestamptz
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    p.currency,
    p.status,
    coalesce(sum(p.amount_minor), 0)::bigint,
    count(*)::bigint,
    max(p.updated_at)
  from public.payouts p
  where p.owner_id = p_owner_id
  group by p.currency, p.status;
$$;

revoke all on function public.merchant_payout_summary(uuid)
  from public, anon, authenticated;
grant execute on function public.merchant_payout_summary(uuid) to service_role;

create or replace function public.admin_payout_summary(p_currency text)
returns table (
  status text,
  amount_minor bigint,
  payout_count bigint
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    p.status,
    coalesce(sum(p.amount_minor), 0)::bigint,
    count(*)::bigint
  from public.payouts p
  where p.currency = upper(p_currency)
  group by p.status;
$$;

revoke all on function public.admin_payout_summary(text)
  from public, anon, authenticated;
grant execute on function public.admin_payout_summary(text) to service_role;
