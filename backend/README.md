# SHONAX shared backend

Production Express 5 + TypeScript API serving the SHONAX customer app and admin
console. Supabase provides Auth and Postgres. One backend deployment is shared by
both frontends.

## Architecture

```text
backend/
├── src/
│   ├── contracts/            # Shared wire types (no secrets)
│   ├── server/
│   │   ├── index.ts          # Bootstrap, listen, graceful shutdown
│   │   ├── app.ts            # Express assembly and error handling
│   │   ├── config.ts         # Environment validation (fails closed)
│   │   ├── auth/             # Supabase token verification + trusted roles
│   │   ├── middleware/       # Request ID, CORS, headers, limits, validation
│   │   ├── data/             # Owner-scoped/admin Supabase queries
│   │   ├── payments/         # Provider adapter, checkout, webhooks, refunds
│   │   └── routes/           # /api/v1 routers
│   └── ...                   # Existing shared auth/payment foundations
├── supabase/migrations/      # Apply in order through Supabase
├── tests/                    # Unit + integration tests
└── .env.example
```

The API is exposed under `/api/v1`. Success responses use
`{ data, meta: { requestId, pagination? } }`; failures use
`{ error: { code, message, details? }, requestId }`.

### Main endpoint groups

- `GET /health`, `/health/ready`, `/health/live` — readiness/liveness
- `GET /docs`, `GET /openapi.json` — API documentation (disable with `ENABLE_API_DOCS=false`)
- `/auth/me`, `/account/profile`, `/account/settings`
- `/dashboard`, `/dashboard/summary`, `/dashboard/analytics`
- `/payment-links` and `/payment-links/:id`
- `/public/payment-links/:code` and `/public/payment-links/:code/checkout`
- `/transactions`, `/customers`, `/payouts`
- `/reports/summary`, `/reports/export.csv`
- `/webhooks/payments/:provider`
- `/admin/*` — overview, users, transactions, provider events, commissions,
  settlements, refunds, disputes, compliance, audit logs, platform settings

## Security model

- Supabase access tokens are verified with `auth.getUser(token)`. The backend
  never trusts a role sent by a browser.
- Roles are read only from the server-controlled `public.user_roles` table.
  Missing or failed lookups default to the normal `user` role.
- Unverified email sessions are rejected with `403 email_not_verified`.
- Admin role provisioning is a manual SQL operation; there is no public admin
  registration or metadata path.
- Supabase service-role keys exist only in this deployment. They are never
  exposed to `frontend/` or `admin/`.
- `helmet`, explicit CORS origins, request IDs, per-IP rate limiting, bounded
  request bodies, structured logging, and graceful shutdown are enabled.
- Payment status changes only after server-side provider verification or a
  verified webhook signature. Browser redirects and request bodies cannot mark a
  payment successful.
- Provider events are deduplicated by `(provider, provider_event_id)`.
- Webhook signatures are checked over the raw request body.
- Payments fail closed with `503 payment_provider_unconfigured` when no provider
  is configured.

## Database migrations

Apply these in order to the Supabase project:

1. `supabase/migrations/20261211000000_create_user_profiles.sql` (existing)
2. `supabase/migrations/20261212000000_create_platform_foundation.sql`
3. `supabase/migrations/20261212000100_create_payment_platform.sql`

Using Supabase CLI:

```bash
supabase link --project-ref <project-ref>
supabase db push
```

Or paste each file into the Supabase SQL editor in order. The application does
not apply migrations automatically.

The payment migration creates owner-scoped RLS, read-only client access, trusted
role storage, audit logs, payment/customer/payout/commission/refund/dispute
tables, updated-at triggers, customer aggregate triggers, and server-only
aggregate RPCs. Browser clients cannot write financial state.

### Provision an admin manually

After creating the user through Supabase Auth:

```sql
insert into public.user_roles (user_id, role)
select id, 'admin' from auth.users where email = 'admin@example.com'
on conflict (user_id) do update set role = 'admin', updated_at = now();
```

## Local development

From the repository root:

```bash
npm install
cp backend/.env.example backend/.env
# fill in SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
npm run dev:api
```

The API listens on `http://localhost:4000` by default. The customer app expects
`SHONAX_API_URL=http://localhost:4000` and
`NEXT_PUBLIC_API_URL=http://localhost:4000`.

### Checks

```bash
npm run typecheck:api
npm run test:api
npm run build:api
```

Tests use a fake store and fake provider. They do not call Supabase or Stripe.

## Render deployment

Deploy `backend/` as a Render **Web Service** from this repository.

- Runtime: Node 20+
- Root Directory: repository root (the API is an npm workspace)
- Build Command:
  `npm ci --workspace=@shonax/backend && npm run build --workspace=@shonax/backend`
- Start Command: `npm run start --workspace=@shonax/backend`
- Health Check Path: `/api/v1/health/live`
- Auto-deploy: enable for `main` if desired

Set these environment variables in Render (never commit them):

| Variable | Required | Notes |
| --- | --- | --- |
| `NODE_ENV` | Yes | `production` |
| `PORT` | No | Render supplies one; default `4000` |
| `CORS_ORIGINS` | Yes | Comma-separated deployed origins, e.g. `https://shonax.com,https://admin.shonax.com` (no localhost, paths, or `*`) |
| `SUPABASE_URL` | Yes | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Server-only secret |
| `SUPABASE_ANON_KEY` | Optional | Token checks use the service-role client |
| `PAYMENT_PROVIDER` | No | `none` or `stripe`; defaults to `none` |
| `STRIPE_SECRET_KEY` | Stripe only | Server-only |
| `STRIPE_WEBHOOK_SECRET` | Stripe only | Verifies webhook signatures |
| `STRIPE_SUCCESS_URL` | Stripe only | Absolute customer return URL |
| `STRIPE_CANCEL_URL` | Stripe only | Absolute cancel URL |
| `PLATFORM_COMMISSION_RATE_BPS` | No | Basis points, default `0` |
| `DEFAULT_CURRENCY` | No | Default `USD` |
| `DEFAULT_TIMEZONE` | No | Default `UTC` |
| `TRUST_PROXY` | No | Default `1` for Render |
| `ENABLE_API_DOCS` | No | Default `true` |
| `LOG_LEVEL` | No | Default `info` |

If `PAYMENT_PROVIDER=stripe`, also register the Stripe webhook endpoint:

```text
https://<render-service-host>/api/v1/webhooks/payments/stripe
```

Use the same signing secret as `STRIPE_WEBHOOK_SECRET`. Without a configured
provider, payment links can still be created and viewed, but checkout, refunds,
and webhooks fail closed.

## Frontend integration

- Customer app (`frontend/`): uses `SHONAX_API_URL` server-side with the signed-in
  Supabase access token, and `NEXT_PUBLIC_API_URL` for guest checkout.
- Admin app (`admin/`): has a shared API client at `admin/src/lib/api/client.ts`
  and Supabase session helpers. The admin sign-in UI is still a placeholder, but
  every admin API request requires a verified `admin` role.
- Neither frontend receives Supabase service-role credentials or payment
  provider secrets.

## Remaining provider work

- Supply real Supabase project credentials and apply the migrations.
- Configure Stripe (or another adapter) when ready.
- Wire the admin sign-in screen to Supabase session cookies before using the
  console in production.
- Provider payouts/transfers are not implemented; payout records can be
  administered but no money movement is invented.
