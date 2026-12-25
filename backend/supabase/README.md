# SHONAX Supabase backend

This folder holds the shared database migrations for the one SHONAX backend.

## Apply the migration

Production is intended to be deployed through the Supabase GitHub integration.
In the Supabase dashboard, open **Project Settings → Integrations → GitHub** and
set:

- Repository: the SHONAX repository.
- Working directory: `backend` (the folder that contains `supabase/`).
- Production branch: `main`.
- **Deploy to production**: enabled.

Every push or merge to `main` then applies pending files in
`backend/supabase/migrations/`. Do not paste this migration into the SQL editor
for production, because doing so creates schema that is missing from the
migration history and the integration will not treat it as applied.

For local verification only (requires the Supabase CLI and Docker):

```bash
supabase link --project-ref <project-ref>
supabase db push --dry-run
```

## What it creates

- `public.profiles` — one row per `auth.users` user.
- Individual/business `account_type`.
- Row Level Security: authenticated users can select their own row and update
  only `full_name`, `phone` and `business_name`. Email, account type, terms
  acceptance and timestamps are controlled by the database trigger.
- A controlled `auth.users` trigger that creates the profile and copies safe
  registration metadata.

There is intentionally no admin role column and no public insert policy.
Privileged/admin accounts must never be creatable through public registration.

## Stage 2 security migration (pending production)

`20261225000000_security_hardening.sql` is additive:

- Confirms `public.admin_notifications` is service-role only.
- Fixes the missing `SELECT` grant on `public.notifications` for authenticated
  owners (the existing owner-read policy could not be used without it).
- Sets `search_path = public, pg_temp` on every function in `public`.
- Revokes `public`/`anon`/`authenticated` execution on `public` functions and
  grants execution only to `service_role`.

Local verification without production access:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/security/local-rls-harness.ps1
```

The harness creates a temporary local PostgreSQL cluster, applies all
migrations in order, runs the cross-user RLS and privilege assertions in
`scripts/security/rls-assertions.sql`, and verifies `pg_dump`/restore row-count
equality. It never connects to production Supabase.

## Required Supabase Auth settings

- Email provider enabled.
- **Confirm email** enabled.
- Add the frontend URLs to Auth → URL Configuration:
  - Site URL (e.g. `https://shonax.com`)
  - Redirect URLs:
    - `https://shonax.com/auth/callback`
    - `http://localhost:3000/auth/callback`
- Keep the service-role key out of all frontend environment variables.
