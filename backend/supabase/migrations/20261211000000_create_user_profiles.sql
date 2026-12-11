-- SHONAX user profiles
-- Shared Supabase database used by the customer frontend and (later) admin app.
-- Public sign-up creates a USER PROFILE ONLY. No admin role column exists here.

do $$
begin
  create type public.account_type as enum ('individual', 'business');
exception
  when duplicate_object then null;
end
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  email text not null,
  phone text not null default '',
  account_type public.account_type not null default 'individual',
  business_name text,
  terms_accepted_at timestamptz,
  terms_version text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is
  'SHONAX user profiles. One row per auth.users record. Admin access is never granted through this table.';
comment on column public.profiles.account_type is
  'Individual or business customer account. Does not grant privileged access.';
comment on column public.profiles.terms_accepted_at is
  'Timestamp the user accepted the SHONAX terms during public registration.';

alter table public.profiles enable row level security;

-- Users may read and update only their own profile row.
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- No insert policy: profile creation happens through the controlled trigger.
-- No delete policy: account deletion is an account-level operation, not a
-- client-side profile action.

-- Users may read their own profile, but may only rewrite the fields the
-- product treats as user-editable. Email, account type, terms acceptance and
-- timestamps are written by the controlled trigger and must not be forged or
-- erased by a client update.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, phone, business_name) on public.profiles to authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_full_name text;
  v_phone text;
  v_account_type public.account_type;
  v_business_name text;
  v_terms_at timestamptz;
begin
  v_full_name := trim(coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  v_phone := trim(coalesce(new.raw_user_meta_data ->> 'phone', ''));
  v_business_name := nullif(
    trim(coalesce(new.raw_user_meta_data ->> 'business_name', '')),
    ''
  );
  -- Registration metadata is user-controlled. Compare the terms flag as text
  -- and timestamp acceptance on the server instead of casting client-supplied
  -- values, so malformed metadata can never break account creation.
  if coalesce(new.raw_user_meta_data ->> 'terms_accepted', 'false') = 'true' then
    v_terms_at := now();
  else
    v_terms_at := null;
  end if;

  if coalesce((new.raw_user_meta_data ->> 'account_type'), 'individual') = 'business' then
    v_account_type := 'business';
  else
    v_account_type := 'individual';
  end if;

  if v_full_name = '' then
    v_full_name := split_part(coalesce(new.email, 'SHONAX user'), '@', 1);
  end if;

  insert into public.profiles (
    id,
    full_name,
    email,
    phone,
    account_type,
    business_name,
    terms_accepted_at,
    terms_version
  )
  values (
    new.id,
    v_full_name,
    coalesce(new.email, ''),
    v_phone,
    v_account_type,
    v_business_name,
    v_terms_at,
    nullif(new.raw_user_meta_data ->> 'terms_version', '')
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Trigger-only helper: never callable by API roles.
revoke all on function public.set_updated_at() from public, anon, authenticated;

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();
