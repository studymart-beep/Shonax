# SHONAX

**Payments Made Simple.**  
Powered by Royce.

SHONAX is a payment collection platform foundation built with Next.js, TypeScript and Tailwind CSS. This repository currently contains the frontend foundation: a public website, a separate user workspace and a separate admin console backed by one shared server-side authentication scaffold.

## Application areas

| Area | URL | Route group | Purpose |
| --- | --- | --- | --- |
| Public website | `/` | `src/app/(public)` | Landing page, product and security overview |
| User registration | `/signup` | `src/app/(auth)` | Public registration UI; user role only |
| User sign-in | `/login` | `src/app/(auth)` | User workspace sign-in UI |
| User workspace | `/dashboard` | `src/app/(user)` | Bright user layout, navigation and dashboard placeholder |
| Admin sign-in | `/admin/login` | `src/app/(admin)` | Separate dark admin sign-in |
| Admin console | `/admin` | `src/app/(admin)` | Dark admin layout, navigation and dashboard placeholder |

The user and admin areas have independent layouts, navigation and sign-in routes. The public website never renders either application shell.

## Shared backend foundation

`src/server/auth` is the single shared server layer used by both protected applications:

- `roles.ts` — the supported roles (`user`, `admin`) and role-to-route helpers.
- `config.ts` — session cookie name and the development-preview switch, kept free of server-only imports so request routing can share them.
- `session.ts` — session type and resolver. **Authentication is not implemented.** Any presented token fails closed.
- `guards.ts` — `requireRole()` server guard used by protected layouts.
- `registration-policy.ts` — public registration always resolves to the `user` role.

Protected layouts call `requireRole()` on the server before rendering. Hiding navigation or buttons is never treated as an access control decision. The guard is designed to be reused by API routes, server actions and data-access functions as the backend grows.

`src/proxy.ts` adds an early request-routing check: in production, anonymous requests to `/dashboard` and `/admin` receive a real `307` redirect to the matching sign-in page. The proxy is only a routing layer, **not** the authorization boundary — the server-side `requireRole()` guard remains authoritative, and role checks must never be moved into client code.

## Development preview for protected dashboards

Because authentication is not connected yet, protected dashboards use an explicitly labelled **development preview session** so the layouts can be reviewed:

- The preview is only created when `NODE_ENV` is `development`.
- It is impossible in a production build or a production server.
- It is labelled in the UI as a preview, not as authentication.
- Disable it with `SHONAX_PREVIEW=false`.

In production, `/dashboard` redirects to `/login` and `/admin` redirects to `/admin/login` with an HTTP `307` until a real session provider is connected.

## Brand tokens

| Token | Value | Usage |
| --- | --- | --- |
| Deep emerald | `#103D32` | Primary brand, user surfaces, admin accents |
| Orange | `#F47735` | Accent, marks, focus and admin highlights |
| White | `#FFFFFF` | Cards and content surfaces |
| Soft ivory | `#F8F7F2` | Public and user application background |
| Dark charcoal | `#202824` | Primary text |

The admin console uses a deeper, darker surface palette derived from the emerald brand colour, while the user workspace stays bright and ivory-led.

## Build tooling

This project can build with either Webpack or Turbopack:

- `npm run dev` / `npm run build` use Webpack. Tailwind CSS v4 is compiled through `postcss.config.mjs`, so these scripts work on platforms without native Turbopack bindings (including Android/arm64).
- `npm run dev:turbo` / `npm run build:turbo` use Turbopack, which needs native bindings for the host platform. On those platforms Tailwind is handled by the `@tailwindcss/turbopack` loader already configured in `next.config.ts`.

## Checks

```bash
npm run lint
npm run build        # includes the TypeScript check
npx tsc --noEmit     # optional standalone type check after a build
```

## Not implemented yet

- Authentication provider and real session storage
- Payment provider integrations
- Persistent data, transactions, customers or reports
- Admin account provisioning workflow
- Audit logging
- Password reset, email verification and other account flows

No sample transactions or financial figures are seeded anywhere in the UI.
