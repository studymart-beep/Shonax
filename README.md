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
- Guest payment pages at `/pay/[linkCode]`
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
- Migrations for payment links, payments, customers, payouts, commissions,
  refunds, disputes, provider events, audit logs, and settings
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

## Checks

```bash
npm run lint
npm run typecheck:api
npm run test:api
npm run build:api
npm run build:frontend
npm run build:admin
```

## Deployment

- Customer app: Vercel project rooted at `frontend/`
- Admin app: Vercel project rooted at `admin/`
- Backend: Render web service using the repository root; follow
  [`backend/README.md`](backend/README.md)

The backend URL is configured through environment variables, not hardcoded in
either app.

## Brand tokens

| Token | Value | Usage |
| --- | --- | --- |
| Deep emerald | `#103D32` | Primary brand |
| Orange | `#F47735` | Accent / CTAs |
| White | `#FFFFFF` | Surfaces |
| Soft ivory | `#F8F7F2` | Background |
| Dark charcoal | `#202824` | Text |
