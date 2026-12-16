-- SHONAX dashboard and admin listing performance.
--
-- 1) The merchant dashboard currently issues four queries for its header:
--    the summary RPC plus three count-only list queries (links, customers,
--    payments). The counts already belong to this aggregate, so return them
--    here and let the API do one query instead of four.
--    Same jsonb return type and all previous keys are preserved.
--
-- 2) Indexes for the listing paths that order or filter globally:
--    - admin lists order by created_at across all merchants, which the
--      owner-first indexes cannot serve;
--    - payout summaries group by status/currency;
--    - audit filters match action/resource_type.
--    Additive only: no table, column or record is changed.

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
    ),
    -- Workspace-wide counts: one request instead of four.
    'paymentLinkCount', (
      select count(*) from public.payment_links where owner_id = p_owner_id
    ),
    'customerCount', (
      select count(*) from public.customers where owner_id = p_owner_id
    ),
    'transactionCount', (
      select count(*) from public.payments where owner_id = p_owner_id
    )
  );
$$;

revoke all on function public.get_owner_dashboard_summary(uuid, text)
  from public, anon, authenticated;
grant execute on function public.get_owner_dashboard_summary(uuid, text)
  to service_role;

-- Global listing order (admin transactions, links, payouts, refunds).
create index if not exists payments_created_at_idx
  on public.payments (created_at desc);
create index if not exists payment_links_created_at_idx
  on public.payment_links (created_at desc);
create index if not exists payouts_created_at_idx
  on public.payouts (created_at desc);
create index if not exists payouts_status_created_idx
  on public.payouts (status, created_at desc);
create index if not exists payouts_currency_status_idx
  on public.payouts (currency, status);
create index if not exists platform_commissions_created_at_idx
  on public.platform_commissions (created_at desc);
create index if not exists platform_commissions_currency_status_idx
  on public.platform_commissions (currency, status);
create index if not exists refunds_created_at_idx
  on public.refunds (created_at desc);
create index if not exists disputes_opened_at_idx
  on public.disputes (opened_at desc);

-- Audit filtering (action / resource type) with newest-first order.
create index if not exists audit_logs_action_created_idx
  on public.audit_logs (action, created_at desc);
create index if not exists audit_logs_resource_type_created_idx
  on public.audit_logs (resource_type, created_at desc);
