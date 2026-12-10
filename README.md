# SHONAX

**Payments Made Simple.**  
*Powered by Royce*

SHONAX is a professional payment collection platform foundation built with Next.js, TypeScript, and Tailwind CSS.

## Architecture (3 application folders)

```text
.
├── frontend/   # Customer-facing Next.js app (public site + user workspace)
├── backend/    # Shared backend/server logic package used by both apps
├── admin/      # Administrator Next.js app (separate admin console)
├── package.json
├── package-lock.json
└── README.md
```

### `frontend/` (customer-facing app)
- Public landing page (`/`)
- User registration (`/signup`) and login (`/login`)
- User dashboard (`/dashboard`)
- User navigation/components/styles/assets
- **No admin links, admin login references, admin navigation, or admin information**

### `admin/` (administrator app)
- Separate admin login interface (`/admin/login`)
- Admin dashboard (`/admin`)
- Admin navigation/layouts/components/styles
- Placeholders for user/business management, transaction monitoring, commission management, settlement management, reports, and platform settings

### `backend/` (shared backend package: `@shonax/backend`)
One shared backend codebase consumed by both Next.js apps (no duplicated backend logic):
- `auth/` — shared session/config, role model, server-side `requireRole()` guards, registration policy
- `lib/routes` — canonical route/role mapping helpers
- `db/` — database access boundary (not connected)
- `payments/` — payment processing/provider integration boundary (not connected)
- `webhooks/` — webhook handling boundary (not connected)
- `commission/` — commission calculation boundary (not connected)
- `settlements/` — settlement logic boundary (not connected)
- `validation/` — shared validation utilities
- `security/` — shared security utilities

## Key rules enforced in the foundation

- **Separate apps:** customer frontend and admin frontend are separate Next.js applications.
- **One shared backend:** both apps import `@shonax/backend` for auth/roles/guards/server logic.
- **Server-side access control:** protected layouts call `requireRole()` on the server before rendering. `src/proxy.ts` in each app provides route-level redirecting, but the authoritative check is server-side.
- **Fail closed:** sessions are not trusted until a real auth provider verifies them (`getSession()` returns `null` until connected).
- **Public signup is user-only:** `resolvePublicSignupRole()` always returns `user`; admin accounts cannot be created by public registration.
- **No fake data/integrations:** no payment providers, no real auth, no seeded transactions/financial figures.

## Vercel deployment (recommended)

This repo is an **npm workspaces monorepo** with two deployable Next.js apps and one shared backend package.

Deploy as **two Vercel projects** from the same GitHub repo:

1. **Customer site (frontend)**
   - Vercel Project Root Directory: `frontend`
   - Framework Preset: Next.js
   - Install Command: `npm install` (run from repo root / default workspace install)
   - Build Command: `npm run build` (or `next build --webpack`)
   - Output: Next.js default

2. **Admin console (admin)**
   - Vercel Project Root Directory: `admin`
   - Framework Preset: Next.js
   - Install Command: `npm install`
   - Build Command: `npm run build` (or `next build --webpack`)
   - Output: Next.js default

`backend/` is **not** deployed separately. It is a shared workspace package bundled/transpiled into both apps (`transpilePackages: ["@shonax/backend"]`).

### Environment variables (optional cross-app links)
- `admin` app: `NEXT_PUBLIC_FRONTEND_URL` — customer site base URL (e.g. `https://shonax.example.com`) used for “Back to SHONAX” / “User sign in” links.
- `frontend` app: none required for the foundation.

### Route notes
- Frontend owns: `/`, `/login`, `/signup`, `/dashboard`
- Admin owns: `/admin/login`, `/admin` (also `/` redirects to `/admin`)
- Because admin is a separate deployment, serve it on an admin subdomain (recommended, e.g. `admin.shonax.com`) while keeping the same route paths.

## Local development

From the repo root:

```bash
npm install
npm run dev:frontend   # customer app
npm run dev:admin      # admin app
```

Or inside an app folder:

```bash
cd frontend && npm run dev
cd admin && npm run dev
```

## Checks

```bash
npm run lint
npm run build
```

(These run checks/builds for both Next.js apps.)

## Brand tokens

| Token | Value | Usage |
| --- | --- | --- |
| Deep emerald | `#103D32` | Primary brand |
| Orange | `#F47735` | Accent / CTAs |
| White | `#FFFFFF` | Surfaces |
| Soft ivory | `#F8F7F2` | Background |
| Dark charcoal | `#202824` | Text |

## Not implemented yet

- Real authentication provider/session verification
- Database and persistent data models
- Payment provider integrations / webhooks
- Commission and settlement processing
- Real admin account provisioning workflow
- Audit logging, rate limiting, production security hardening
