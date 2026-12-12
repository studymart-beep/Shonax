-- SHONAX advanced checkout form builder, submissions and secure uploads.
--
-- Additive only. Existing payment_links.custom_fields JSONB now stores the
-- richer field definitions (label, description, placeholder, options,
-- allowed file types, size/validation rules). Submitted answers are copied
-- into immutable checkout_submissions rows so later edits to a link never
-- rewrite historical customer information.

-- ---------------------------------------------------------------------------
-- Form versioning on payment links
-- ---------------------------------------------------------------------------
alter table public.payment_links
  add column if not exists form_version integer not null default 1 check (form_version >= 1);

create index if not exists payment_links_custom_fields_gin_idx
  on public.payment_links using gin (custom_fields);

-- ---------------------------------------------------------------------------
-- Checkout submissions (immutable snapshot of one guest checkout attempt)
-- ---------------------------------------------------------------------------
create table if not exists public.checkout_submissions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  payment_link_id uuid not null references public.payment_links (id) on delete cascade,
  payment_id uuid references public.payments (id) on delete set null,
  idempotency_key text,
  form_version integer not null default 1 check (form_version >= 1),
  field_snapshot jsonb not null default '[]'::jsonb check (jsonb_typeof(field_snapshot) = 'array'),
  answers jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object'),
  customer_name text,
  customer_email text not null,
  customer_phone text,
  amount_minor bigint,
  currency text check (currency is null or currency ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default now()
);

create index if not exists checkout_submissions_link_created_idx
  on public.checkout_submissions (payment_link_id, created_at desc);
create index if not exists checkout_submissions_owner_created_idx
  on public.checkout_submissions (owner_id, created_at desc);
create index if not exists checkout_submissions_payment_idx
  on public.checkout_submissions (payment_id);
create unique index if not exists checkout_submissions_owner_idempotency_idx
  on public.checkout_submissions (owner_id, idempotency_key)
  where idempotency_key is not null;

comment on table public.checkout_submissions is
  'Immutable snapshot of one guest checkout. field_snapshot and answers are copied at submission time and never rewritten when a link is edited.';

-- ---------------------------------------------------------------------------
-- Checkout uploads (private files in the checkout-uploads storage bucket)
-- ---------------------------------------------------------------------------
create table if not exists public.checkout_uploads (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  payment_link_id uuid not null references public.payment_links (id) on delete cascade,
  submission_id uuid references public.checkout_submissions (id) on delete set null,
  payment_id uuid references public.payments (id) on delete set null,
  field_id text not null check (char_length(field_id) between 1 and 60),
  storage_path text not null unique,
  original_name text not null check (char_length(original_name) between 1 and 255),
  content_type text not null check (content_type = 'application/pdf'),
  size_bytes bigint not null check (size_bytes > 0),
  status text not null default 'pending' check (status in ('pending', 'verified', 'rejected')),
  checksum_sha256 text,
  created_at timestamptz not null default now(),
  verified_at timestamptz,
  expires_at timestamptz not null
);

create index if not exists checkout_uploads_owner_link_idx
  on public.checkout_uploads (owner_id, payment_link_id, created_at desc);
create index if not exists checkout_uploads_submission_idx
  on public.checkout_uploads (submission_id);
create index if not exists checkout_uploads_payment_idx
  on public.checkout_uploads (payment_id);
create index if not exists checkout_uploads_pending_expires_idx
  on public.checkout_uploads (status, expires_at) where status = 'pending';

comment on table public.checkout_uploads is
  'Private checkout files. Objects live in the private checkout-uploads bucket and are only reachable through backend-issued signed URLs after an ownership check. Pending rows expire so abandoned checkouts are cleaned up.';

-- ---------------------------------------------------------------------------
-- Private storage bucket (no public access)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('checkout-uploads', 'checkout-uploads', false)
on conflict (id) do update set public = false;

-- Storage RLS notices: service_role bypasses these policies. Authenticated
-- browser clients get no direct bucket access; all guest uploads use
-- backend-issued signed upload URLs tied to a checkout_uploads row.

drop policy if exists "SHONAX checkout uploads are backend managed" on storage.objects;
create policy "SHONAX checkout uploads are backend managed"
  on storage.objects for all to authenticated, anon
  using (bucket_id = 'checkout-uploads' and false)
  with check (bucket_id = 'checkout-uploads' and false);

-- ---------------------------------------------------------------------------
-- RLS: submissions and uploads are server-only (service role) with
-- owner-scoped authenticated reads for dashboard display.
-- ---------------------------------------------------------------------------
alter table public.checkout_submissions enable row level security;
alter table public.checkout_uploads enable row level security;

revoke all on public.checkout_submissions from anon, authenticated;
revoke all on public.checkout_uploads from anon, authenticated;

grant select, insert, update, delete on public.checkout_submissions to service_role;
grant select, insert, update, delete on public.checkout_uploads to service_role;

grant select on public.checkout_submissions to authenticated;
grant select on public.checkout_uploads to authenticated;

drop policy if exists "Owners can view own checkout submissions" on public.checkout_submissions;
create policy "Owners can view own checkout submissions"
  on public.checkout_submissions for select to authenticated
  using (auth.uid() = owner_id);

drop policy if exists "Owners can view own checkout uploads" on public.checkout_uploads;
create policy "Owners can view own checkout uploads"
  on public.checkout_uploads for select to authenticated
  using (auth.uid() = owner_id);
