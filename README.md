# SHONAX

**Payments Made Simple.**  
*Powered by Royce*

SHONAX is a payment collection platform with two independently deployed
frontends and one shared API.

## Applications

```text
.
├── frontend/   # Customer site + user dashboard (Next.js, Vercel)
├── backend/    # Shared API (Express 5 + TypeScript, Render)
├── admin/      # Administrator console (Next.js, Vercel)
├── package.json
├── package-lock.json
└── README.md
```

Exactly three application folders are used. `backend/` serves both frontends and
is deployed once.

### Customer frontend
- Public site, Supabase signup/login/verification/password recovery
- Dashboard, payment links, transactions, customers, payouts, reports
- Payment-link list with search, status filter, pagination, copyable URLs,
  per-link stats and currency-separated collected totals
- Payment-link detail (`/dashboard/payment-links/[id]`) with payments and audit
  trail, plus a full edit form and disable action
- Advanced checkout form builder (`Customer Information / Checkout Form`): 11 field
  types including dropdowns, checkboxes and secure PDF document uploads, previewed
  before publishing and rendered automatically on the public checkout
- Guest payment pages at `/pay/[linkCode]` with Paystack currency selection,
  a live server-locked FX quote, and `/pay/result?reference=...` verification
- Server-side calls to the shared API with the signed-in Supabase access token
- Honest empty/unavailable states; no fabricated financial data

### Admin frontend
- Separate console at `/admin`
- Prepared shared API client in `src/lib/api/client.ts`
- Supabase session helpers for a future sign-in wiring
- Admin authorization is always enforced by the shared API, never by the UI
- The sign-in form is still a placeholder; see `backend/README.md`

### Shared backend
- Express 5 API under `/api/v1`
- Supabase Auth token verification and server-controlled roles
- Owner-scoped data access, admin APIs, payment provider adapter, webhooks
- Paystack checkout plus server-locked FX quotes and a provider-neutral rate
  adapter (`open.er-api.com` daily reference rates)
- Migrations for payment links, payments, FX quotes, rate snapshots, customers,
  payouts, commissions, refunds, disputes, provider events, audit logs, and
  settings
- Health checks, API docs, validation, CORS, rate limiting, security headers,
  structured logging, and graceful shutdown

See [`backend/README.md`](backend/README.md) for architecture, environment
variables, migrations, security rules, provider setup, and Render deployment.

## Key rules

- One shared backend; both frontends call the same API.
- Roles are server-controlled in `public.user_roles`. Browser-supplied roles are
  ignored and admin accounts cannot be created by public registration.
- Payment success only comes from server-side provider verification or a
  signature-verified webhook. A browser cannot mark a payment successful.
- Service-role and provider secrets live only on the backend deployment.
- Amounts are integer minor currency units. No fake totals or demo records.
- Financial state fails closed when Supabase or a payment provider is missing.
- Exchange rates are daily reference rates, not live interbank quotes. Quotes
  are locked server-side for a short window, and stale rates cannot back a new
  quote. Unsupported Paystack currencies fail instead of charging silently in
  another currency.
- Paystack starts in `test` mode. Live mode is not enabled by this repository
  and must not be switched on until a real test transaction and a verified
  webhook both succeed.

## Local development

```bash
npm install

# terminal 1 — shared API
cp backend/.env.example backend/.env
npm run dev:api

# terminal 2 — customer app
npm run dev:frontend

# terminal 3 — admin app
npm run dev:admin
```

Required frontend environment variables are documented in
[`frontend/.env.example`](frontend/.env.example) and
[`admin/.env.example`](admin/.env.example). Never add the Supabase service-role
key or payment provider secrets to either frontend.

The customer app resolves its backend base from `SHONAX_API_URL` first, then
`NEXT_PUBLIC_API_URL`. The same two names are the only supported backend URL
variables; there is no third alias. `SHONAX_API_URL` is read at server runtime.
`NEXT_PUBLIC_API_URL` is inlined into the browser bundle at build time and is
used by guest checkout, so it must be set before the production build starts and
the app must be redeployed after changing it.

## Checks

```bash
npm run lint
npm run typecheck:api
npm run typecheck:frontend
npm run test:api
npm run test:frontend
npm run build:api
npm run build:frontend
npm run build:admin
```

`build:frontend` runs a pre-build configuration check. The Next.js config also
runs the same check while a Vercel production build loads, because Vercel does
not always invoke npm `prebuild` scripts. A Vercel production build now fails
when the shared API URL is missing or invalid instead of publishing a dashboard
that can only show "not configured". Local builds only warn so the app can still
compile without a live backend.

## Deployment

- Customer app: Vercel project rooted at `frontend/`
- Admin app: Vercel project rooted at `admin/`
- Backend: Render web service using the repository root; follow
  [`backend/README.md`](backend/README.md)

Customer app Vercel environment variables (Production and Preview):

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://rnbjsgogyflojsmoojbd.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon/publishable key |
| `SHONAX_API_URL` | `https://shonax.onrender.com` |
| `NEXT_PUBLIC_API_URL` | `https://shonax.onrender.com` |
| `NEXT_PUBLIC_SITE_URL` | `https://shonax.vercel.app` |

Backend payment/FX variables (`PAYMENT_PROVIDER=paystack`, `PAYSTACK_MODE`,
`PAYSTACK_SECRET_KEY`, `PAYSTACK_WEBHOOK_SECRET`, `PAYSTACK_ENABLED_CURRENCIES`,
`FX_*`) are documented in [`backend/.env.example`](backend/.env.example) and
[`backend/README.md`](backend/README.md). Register the Paystack webhook at
`https://<backend-host>/api/v1/webhooks/payments/paystack`.

The backend URL is configured through environment variables, not hardcoded in
either app. Changing `NEXT_PUBLIC_API_URL` requires a new build/deployment; the
server-only `SHONAX_API_URL` is read at runtime.

If Dashboard, Customers or Payment Links show "The shared payment API is not
configured for this deployment yet.", the customer Vercel project is missing
`SHONAX_API_URL` and `NEXT_PUBLIC_API_URL`. Confirm both variables are enabled
for the environment being viewed (Production and Preview), then trigger a new
deployment. Adding or changing environment variables does not modify an existing
deployment automatically.

## Brand tokens

| Token | Value | Usage |
| --- | --- | --- |
| Deep emerald | `#103D32` | Primary brand |
| Orange | `#F47735` | Accent / CTAs |
| White | `#FFFFFF` | Surfaces |
| Soft ivory | `#F8F7F2` | Background |
| Dark charcoal | `#202824` | Text |
