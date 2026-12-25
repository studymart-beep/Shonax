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
- `/payment-links`, `/payment-links/:id`, plus `/:id/stats`, `/:id/payments`, `/:id/audit`
- `/public/currencies`, `/public/fx/quotes`
- `/public/registration/attempts` (per-email registration attempt gate; generic allow/deny only)
- `/public/payment-links/:code/uploads`, `/public/payment-links/:code/uploads/:uploadId/complete` (signed guest uploads, verified by content)
- `/payment-links/:id/submissions`, `/payment-links/:id/files/:fileId/download`, `/payment-links/:id/reopen`
- `/public/payment-links/:code`, `/public/payment-links/:code/checkout`
- `/public/payments/:reference`, `/public/payments/:reference/verify`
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
- Redis is an optional read-model cache only. Without `REDIS_URL` the API reads
  Supabase directly, and a Redis failure always falls back to the database.
  Cached values exclude credentials, sessions and personal details, and are
  invalidated on financial writes. The administrator-only
  `GET /api/v1/health/details` reports `checks.cache` as
  `{ configured, adapter, reachable }` without ever returning the Redis URL or
  credentials.
- Payment status changes only after server-side provider verification or a
  verified webhook signature. Browser redirects and request bodies cannot mark a
  payment successful.
- Provider events are deduplicated by `(provider, provider_event_id)`.
- Webhook signatures are checked over the raw request body. Paystack accepts both
  the newer `Paystack-Signature` header (HMAC-SHA512 over `${t}.${rawBody}` with
  the `whsec_` secret and a ±300 second window) and the legacy
  `x-paystack-signature` header (HMAC-SHA512 of the raw body with the secret
  key). A present-but-invalid modern signature never falls back to the legacy one.
- Provider verification compares amount, currency and reference. A mismatch is
  recorded as `failed`, never `successful`.
- Processing fees: `bearer` only chooses between the Paystack main account and
  the subaccount, so it does not make the customer pay. The customer-paid fee
  comes from Paystack's dashboard setting "Pass fees to customers"; Paystack
  adds the real fee at checkout. SHONAX initializes only the merchant amount
  and verifies against Paystack's `requested_amount`, recording the actual
  fee-inclusive charge and fee separately. `PAYSTACK_FEE_PASSTHROUGH` /
  `PAYSTACK_FEE_SCHEDULE` only control the on-page estimate.
- Refunds and disputes are adjusted through the append-only
  `financial_adjustments` ledger. Original payments, commissions, refunds and
  settlements are never edited or deleted.
- FX quotes are created and consumed server-side. The browser cannot choose the
  final amount or currency; checkout validates the quote against the current link.
- Payments fail closed with `503 payment_provider_unconfigured` when no provider
  is configured.

## Database migrations

Apply these in order to the Supabase project:

1. `supabase/migrations/20261211000000_create_user_profiles.sql` (existing)
2. `supabase/migrations/20261212000000_create_platform_foundation.sql`
3. `supabase/migrations/20261212000100_create_payment_platform.sql`
4. `supabase/migrations/20261212000200_paystack_fx_and_links.sql`
5. `supabase/migrations/20261212000300_checkout_form_builder_uploads.sql` (advanced checkout form builder, immutable submissions, private `checkout-uploads` storage bucket)
6. `supabase/migrations/20261213000000_settings_notifications_and_payout_accounts.sql` (account settings, notifications, payout accounts)
7. `supabase/migrations/20261214000000_notifications_mfa_preferences.sql` (notification deliveries, MFA recovery codes, appearance/regional preference columns)
8. `supabase/migrations/20261215000000_platform_commission_1pct.sql` (aligns the stored commission setting to the 1% model)
9. `supabase/migrations/20261216000000_payment_link_summary.sql` (merchant-wide payment-link aggregates)
10. `supabase/migrations/20261217000000_payment_link_stats.sql` (per-link stats aggregates)
11. `supabase/migrations/20261218000000_financial_integrity.sql` (processing-fee evidence columns, refund/dispute adjustment ledger, provider identifiers, merchant-amount aggregates)
12. `supabase/migrations/20261219000000_payment_link_slugs.sql` (branded `/p/<slug>` public URLs; nullable and not backfilled)

Migrations 11 and 12 are additive: new nullable columns, new indexes and a
new append-only ledger table. They do not backfill, drop or rewrite existing
rows, and previously shared `/pay/<code>` URLs remain valid.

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

The Paystack/FX migration adds `payment_links.image_url`, customer-collection
flags, `fx_quotes`, `exchange_rate_snapshots`, and payment FX/base-currency
columns. It preserves existing rows (existing payments behave as same-currency
charges) and keeps all FX tables server-only.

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
| `PAYMENT_PROVIDER` | No | `none`, `stripe` or `paystack`; defaults to `none` |
| `STRIPE_SECRET_KEY` | Stripe only | Server-only |
| `STRIPE_WEBHOOK_SECRET` | Stripe only | Verifies webhook signatures |
| `STRIPE_SUCCESS_URL` | Stripe only | Absolute customer return URL |
| `STRIPE_CANCEL_URL` | Stripe only | Absolute cancel URL |
| `PAYSTACK_MODE` | Paystack | `test` (default) or `live`; must match the key prefix |
| `PAYSTACK_SECRET_KEY` | Paystack | Server-only; required for checkout |
| `PAYSTACK_WEBHOOK_SECRET` | Paystack | `whsec_...` signing secret |
| `PAYSTACK_CALLBACK_URL` | Paystack | Absolute buyer return URL: the deployed frontend result page, e.g. `https://<frontend-host>/pay/result`. Paystack redirects there with `?reference=…`; checkout is reported unavailable while this is unset. |
| `PAYSTACK_CANCEL_URL` | Paystack | Optional cancel URL |
| `PAYSTACK_ENABLED_CURRENCIES` | Paystack | Kept for compatibility; SHONAX enables `NGN` only regardless of this value |
| `FX_PROVIDER` | No | Legacy. SHONAX is NGN-only and issues no currency conversions |
| `FX_BASE_URL` | No | Legacy, unused by the NGN-only checkout |
| `FX_STALE_AFTER_MINUTES` | No | Legacy, unused by the NGN-only checkout |
| `FX_CACHE_TTL_MINUTES` | No | Legacy, unused by the NGN-only checkout |
| `FX_QUOTE_TTL_SECONDS` | No | Payment quote lifetime, default `900` |
| `FX_MARKUP_BPS` | No | Legacy, always `0` on the NGN-only checkout |
| `PLATFORM_COMMISSION_RATE_BPS` | No | Basis points, default `100` (1%). The database `platform_settings` row is the runtime source of truth; this env value is only a fallback when that row is missing/unreadable. |
| `DEFAULT_CURRENCY` | No | Ignored: the platform always operates in `NGN` |
| `DEFAULT_TIMEZONE` | No | Default `UTC` |
| `TRUST_PROXY` | No | Default `1` for Render |
| `REGISTRATION_EMAIL_LIMIT` | No | Allowed registration attempts per normalized email, default `5` |
| `REGISTRATION_EMAIL_WINDOW_MS` | No | Per-email cooldown window, default `900000` (15 min) |
| `REGISTRATION_IP_LIMIT` | No | Secondary per-IP registration guard, default `60` per window (generous for shared networks) |
| `REGISTRATION_IP_WINDOW_MS` | No | Per-IP registration window, default `900000` (15 min) |
| `REDIS_URL` | No | Redis connection URL for the read-model cache, e.g. `redis://host:6379`. Upstash and any TLS endpoint must use `rediss://` (ioredis enables TLS from the scheme). When empty, no caching is used and the API reads Supabase directly |
| `CACHE_ENABLED` | No | Default `true`; set `false` to disable caching even when `REDIS_URL` is set |
| `CACHE_NAMESPACE` | No | Key prefix for cached read models, default `shonax:v1` |
| `ENABLE_API_DOCS` | No | Default `true` |
| `LOG_LEVEL` | No | Default `info` |
| `SUPABASE_CHECKOUT_BUCKET` | No | Private storage bucket for checkout files (default `checkout-uploads`, created by migration) |
| `CHECKOUT_UPLOAD_MAX_MB` | No | Deployment-wide upload size cap in MB (default `10`, per-field limits can be lower) |
| `CHECKOUT_UPLOAD_ALLOWED_TYPES` | No | Comma-separated allowed MIME types (PDF only) |
| `CHECKOUT_UPLOAD_RETENTION_HOURS` | No | How long abandoned pending uploads are kept before cleanup (default `24`) |

If `PAYMENT_PROVIDER=stripe`, register the Stripe webhook endpoint:

```text
https://<render-service-host>/api/v1/webhooks/payments/stripe
```

If `PAYMENT_PROVIDER=paystack`, register the Paystack webhook endpoint:

```text
https://<render-service-host>/api/v1/webhooks/payments/paystack
```

Use the same signing secret as `PAYSTACK_WEBHOOK_SECRET` (or the secret key for
the legacy header). Without a configured provider, payment links can still be
created and viewed, but checkout, refunds, and webhooks fail closed.

## Paystack and currency notes

- Start with `PAYSTACK_MODE=test`. Do not switch to live until a real test
  transaction and a verified test webhook have both succeeded.
- SHONAX is Naira-only: new links, quotes and charges are always `NGN`, and
  Paystack receives `NGN`. The API returns `currency_unsupported` for any
  other currency instead of silently charging it.
- Naira keeps the Paystack NGN minimum. The API returns `amount_below_minimum`
  with the required minor-unit amount.
- Exchange-rate conversion is no longer offered. Historical records in other
  currencies are still stored and displayed in their original currency.
- Quotes are locked server-side for `FX_QUOTE_TTL_SECONDS`; checkout validates
  that the link amount/currency still match and that the quote is unexpired.

## Frontend integration

- Customer app (`frontend/`): uses `SHONAX_API_URL` server-side with the signed-in
  Supabase access token, and `NEXT_PUBLIC_API_URL` for guest checkout.
- Admin app (`admin/`): separate administrator console with Supabase
  cookie-based sign-in, a server-side role check against the backend, and a
  shared API client at `admin/src/lib/api/client.ts`. Every admin API request
  requires a verified `admin` role; the UI is never the access control.
- Neither frontend receives Supabase service-role credentials or payment
  provider secrets.

## Merchant settlement tracking

Paystack settles each merchant's split share to its connected subaccount on
its own settlement cycle. SHONAX never initiates a transfer or a payout
operation; it only reads the provider's settlement records:

1. The reconciliation sweep (`PAYOUT_RECONCILIATION_INTERVAL_MS`, default 15
   minutes) loads payout ledger rows still in `pending`/`processing`.
2. For each merchant it lists **successful** Paystack settlements for that
   merchant's subaccount (`GET /settlement?subaccount=...&status=success`).
3. It reads the transactions of each settlement
   (`GET /settlement/:id/transactions`) and matches each transaction reference
   to the existing payout created for that payment (`po_<payment reference>`).
4. Only a match on owner, reference and currency can move the payout to
   `paid`, with a compare-and-set update that records the settlement id,
   settlement transaction id and settlement date in the payout metadata.
   Duplicate settlements therefore update nothing twice.
5. The merchant is notified once (`Payout Successful`). Administrators get a
   deduplicated notification (bell in the admin console, backed by
   `admin_notifications`) with merchant name, amount, currency, payment
   reference, settlement reference and date, plus the permanent
   `payout.settlement.confirmed` activity entry.

Admins can force a run with `POST /api/v1/admin/settlements/reconcile`
(optionally `{ "ownerId": "<uuid>" }`).

Open dashboards stay current automatically: the merchant dashboard and payout
history poll every 30 seconds in both the web app and the Flutter app, and the
admin overview, payouts and notifications pages refresh every 30 seconds.
Combined with the 30-second read cache this means a confirmed settlement is
visible without a manual refresh or a new sign-in (typically within one
minute).

## Remaining provider work

- Supply real Supabase project credentials and apply the migrations.
- Configure Stripe (or another adapter) when ready.
- SHONAX does not execute provider payouts/transfers. Merchant split
  settlements are tracked read-only from Paystack's settlement records; no
  money movement is initiated or invented.
