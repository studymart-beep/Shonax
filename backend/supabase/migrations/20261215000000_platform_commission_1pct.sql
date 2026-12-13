-- SHONAX business model: 1% platform commission (100 basis points).
-- The database platform_settings row is the single commission source of
-- truth for ledger accrual; the env value is only a fallback when the
-- row is missing. The original seed defaulted commission_rate_bps to 0,
-- which silently accrued 0% in the ledger while Paystack subaccounts
-- were configured with a 1% split. Align the stored setting to 1%.

insert into public.platform_settings (id, commission_rate_bps)
values (1, 100)
on conflict (id) do update
  set commission_rate_bps = 100,
      updated_at = now();
