# SHONAX admin

Separate Next.js administrator console. It shares the `@shonax/backend`
contracts and calls the shared API; it never accesses the database directly.

## Current state

- `/admin` console shell is implemented and protected by a server-side layout
  guard.
- The shared API admin client lives in `src/lib/api/client.ts`. It attaches the
  signed-in Supabase access token server-side; the API independently resolves
  the caller's `admin` role from `public.user_roles`.
- The sign-in form at `/admin/login` is still a placeholder. Wire it to Supabase
  Auth before using this console in production.
- Navigation items beyond Overview remain marked "Soon". No admin screens were
  redesigned for the shared API.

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

Create the administrator through Supabase Auth, then assign the role manually:

```sql
insert into public.user_roles (user_id, role)
select id, 'admin' from auth.users where email = 'admin@example.com'
on conflict (user_id) do update set role = 'admin', updated_at = now();
```

## Commands

```bash
npm run lint --workspace=@shonax/admin
npm run build --workspace=@shonax/admin
```
