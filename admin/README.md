# SHONAX admin

Separate Next.js administrator console. It shares the `@shonax/backend`
contracts and calls the shared API; it never accesses the database directly.

## Current state

- `/admin/login` signs in with Supabase Auth (email + password, password
  visibility toggle, validation, loading and error states) and signs out from
  every console page.
- `/admin` and every console route are protected by two server-side checks:
  Supabase `getUser()` for the session, then `GET /admin/session` so the
  SHONAX backend resolves the trusted `admin` role from
  `public.user_roles`. A signed-in merchant sees an access-denied screen.
- Console pages: Overview, Merchants (+ merchant details), Payment Links,
  Transactions, Revenue & Commission, Settlements, Activity Logs and Settings.
- All data is fetched server-side with the administrator's access token. The
  browser never receives a service-role key, and the UI never sends a role of
  its own.

Hiding navigation is a design choice, never an access control: the backend
enforces `requireAdmin` on every admin endpoint.

## Environment

Copy `.env.example` and set:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SHONAX_API_URL` (server-side shared API base)
- `NEXT_PUBLIC_API_URL` (browser-safe API base, if needed)
- `NEXT_PUBLIC_SITE_URL` / `NEXT_PUBLIC_FRONTEND_URL`

Never add `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY`, or
`STRIPE_WEBHOOK_SECRET` here. Those belong only to the Render backend.

## Admin provisioning

Administrator accounts are created through Supabase Auth, then assigned the
role in the database. There is no public admin sign-up.

1. In the Supabase Dashboard, create (or invite) the administrator user under
   **Authentication → Users** using the administrator email.
2. Run this once in the SQL editor, replacing the email:

```sql
insert into public.user_roles (user_id, role)
select id, 'admin' from auth.users where email = 'admin@example.com'
on conflict (user_id) do update set role = 'admin', updated_at = now();
```

The admin console reads the role from `public.user_roles` on every request
through the backend. Removing the row revokes console access.

## Database migration

The console aggregate pages (merchant totals, payment-link stats, platform
financial summary) use service-role-only functions added by:

```
backend/supabase/migrations/20261220000000_admin_console_aggregates.sql
```

Apply it through the Supabase migrations workflow. Until it is applied, the
Overview/Revenue/Settlements pages show an explicit "unavailable" notice
instead of invented totals, and merchant/payment-link aggregate columns render
as unavailable. Nothing breaks or is fabricated.

## Commands

From the repository root:

```bash
npm run dev:admin
npm run lint:admin
npm run build:admin
```

On Vercel, set the project Root Directory to `admin`.
