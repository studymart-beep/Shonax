-- SHONAX single-currency platform: Nigerian Naira (NGN).
--
-- The platform settings row is the runtime currency source of truth for the
-- backend and the admin console. Normalise it to Naira and prevent it from
-- drifting back to a foreign currency.
--
-- Merchant account rows are intentionally NOT rewritten: payout_currency is
-- read as NGN by the backend regardless of its stored historical value, so no
-- merchant account, credential or preference record is modified.

update public.platform_settings
set default_currency = 'NGN',
    updated_at = now()
where id = 1
  and default_currency <> 'NGN';

alter table public.platform_settings
  drop constraint if exists platform_settings_default_currency_ngn;

alter table public.platform_settings
  add constraint platform_settings_default_currency_ngn
  check (default_currency = 'NGN');
