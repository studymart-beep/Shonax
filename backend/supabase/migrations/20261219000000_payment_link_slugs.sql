-- Branded payment-link slugs (`/p/<slug>`).
--
-- Additive only:
--   * the column is nullable and existing rows are NOT backfilled, so every
--     previously shared `/pay/<code>` URL keeps working unchanged;
--   * the unique index ignores NULL rows;
--   * no table is dropped or rewritten.
--
-- Apply through Supabase migrations. This file is not executed by the app.

alter table public.payment_links
  add column if not exists slug text;

comment on column public.payment_links.slug is
  'Human-readable public slug for /p/<slug> share URLs. NULL for links created before branded URLs; their /pay/<code> URL remains valid.';

-- One public namespace across all merchants, case-insensitive.
create unique index if not exists payment_links_slug_unique_idx
  on public.payment_links (lower(slug))
  where slug is not null;

-- Format guard for generated slugs. Added idempotently because Postgres has
-- no `add constraint if not exists`.
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'payment_links_slug_format_check'
      and conrelid = 'public.payment_links'::regclass
  ) then
    alter table public.payment_links
      add constraint payment_links_slug_format_check
      check (slug is null or slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
  end if;
end
$$;
