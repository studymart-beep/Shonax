import { Router, type RequestHandler } from "express";
import type { AppServices } from "../app.js";

type Operation = {
  tags: string[];
  summary: string;
  security?: Array<Record<string, string[]>>;
  responses: Record<string, { description: string }>;
};

function op(tags: string[], summary: string, secured = true): Operation {
  return {
    tags,
    summary,
    ...(secured ? { security: [{ bearerAuth: [] }] } : {}),
    responses: {
      "200": { description: "Success" },
      ...(secured
        ? {
            "401": { description: "Missing or invalid access token" },
            "403": { description: "Insufficient role or ownership" },
          }
        : {}),
    },
  };
}

function buildOpenApi(services: AppServices) {
  const paths: Record<string, Record<string, Operation>> = {
    "/health": { get: op(["System"], "Readiness and database check", false) },
    "/health/live": { get: op(["System"], "Liveness check", false) },
    "/auth/me": { get: op(["Account"], "Resolve the verified caller and role") },
    "/account/profile": {
      get: op(["Account"], "Get the caller's profile"),
      patch: op(["Account"], "Update the caller's editable profile fields"),
    },
    "/account/settings": {
      get: op(["Account"], "Get account preferences"),
      patch: op(["Account"], "Update account preferences"),
    },
    "/dashboard": { get: op(["Dashboard"], "Summary, revenue series and recent transactions") },
    "/dashboard/summary": { get: op(["Dashboard"], "Dashboard totals") },
    "/dashboard/analytics": { get: op(["Dashboard"], "Revenue series by day, week or month") },
    "/payment-links": {
      get: op(["Payment links"], "List the caller's payment links"),
      post: op(["Payment links"], "Create a payment link"),
    },
    "/payment-links/{id}": {
      get: op(["Payment links"], "Get one owned payment link"),
      patch: op(["Payment links"], "Update one owned payment link"),
      delete: op(["Payment links"], "Disable one owned payment link"),
    },
    "/payment-links/{id}/stats": {
      get: op(["Payment links"], "Per-link counts and collected totals by currency"),
    },
    "/payment-links/{id}/payments": {
      get: op(["Payment links"], "Payments belonging to one owned link"),
    },
    "/payment-links/{id}/audit": {
      get: op(["Payment links"], "Audit trail for one owned link"),
    },
    "/public/currencies": {
      get: op(
        ["Public"],
        "Supported currencies, reference rates and checkout availability",
        false,
      ),
    },
    "/public/fx/quotes": {
      post: op(
        ["Public"],
        "Create a server-locked FX quote for a payment link",
        false,
      ),
    },
    "/public/payment-links/{code}": {
      get: op(["Public"], "Look up an active payment link without an account", false),
    },
    "/public/payment-links/{code}/checkout": {
      post: op(
        ["Public"],
        "Initialize guest checkout from a locked FX quote (requires Idempotency-Key header)",
        false,
      ),
    },
    "/public/payments/{reference}": {
      get: op(["Public"], "Read public status for one payment reference", false),
    },
    "/public/payments/{reference}/verify": {
      post: op(
        ["Public"],
        "Re-verify a payment before showing a result",
        false,
      ),
    },
    "/transactions": { get: op(["Transactions"], "List the caller's payment records") },
    "/transactions/{id}": { get: op(["Transactions"], "Get one owned payment record") },
    "/customers": { get: op(["Customers"], "List customers derived from verified payments") },
    "/payouts": { get: op(["Payouts"], "List the caller's settlement records") },
    "/reports/summary": { get: op(["Reports"], "Financial summary for a date range") },
    "/reports/export.csv": { get: op(["Reports"], "CSV export of verified transactions") },
    "/webhooks/payments/{provider}": {
      post: op(
        ["Webhooks"],
        "Authenticated payment notification webhook; signature verified over the raw body",
        false,
      ),
    },
    "/admin/overview": { get: op(["Admin"], "Platform overview") },
    "/admin/users": { get: op(["Admin"], "List users and trusted roles") },
    "/admin/users/{id}": { patch: op(["Admin"], "Update a user or business profile") },
    "/admin/transactions": { get: op(["Admin"], "Monitor all transactions") },
    "/admin/provider-events": { get: op(["Admin"], "Monitor payment notification events") },
    "/admin/commissions": { get: op(["Admin"], "List platform commissions") },
    "/admin/settlements": { get: op(["Admin"], "List payouts and settlements") },
    "/admin/settlements/preview": { get: op(["Admin"], "Preview a settlement window") },
    "/admin/refunds": {
      get: op(["Admin"], "List refunds"),
      post: op(["Admin"], "Create a provider-verified refund"),
    },
    "/admin/disputes": { get: op(["Admin"], "List disputes") },
    "/admin/disputes/{id}": { patch: op(["Admin"], "Update dispute status") },
    "/admin/compliance": { get: op(["Admin"], "List compliance records") },
    "/admin/audit-logs": { get: op(["Admin"], "List audit logs") },
    "/admin/settings": {
      get: op(["Admin"], "Read platform settings"),
      patch: op(["Admin"], "Update platform settings"),
    },
  };

  return {
    openapi: "3.1.0",
    info: {
      title: "SHONAX Shared API",
      version: "1.0.0",
      description:
        "Internal API reference for SHONAX administrators. Access is restricted; financial state changes only through verified payment events.",
    },
    servers: [{ url: "/api/v1" }],
    tags: [
      { name: "System" },
      { name: "Account" },
      { name: "Dashboard" },
      { name: "Payment links" },
      { name: "Public" },
      { name: "Transactions" },
      { name: "Customers" },
      { name: "Payouts" },
      { name: "Reports" },
      { name: "Webhooks" },
      { name: "Admin" },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "access token",
        },
      },
    },
    paths,
    "x-provider": {
      selected: services.provider.name,
      configured: services.provider.configured,
    },
  };
}

export function docsRouter(
  services: AppServices,
  requireAdmin: RequestHandler,
  enabled: boolean,
) {
  const router = Router();

  if (!enabled) return router;

  // Internal operational documentation: administrators only. The guard is
  // scoped to these routes so it never intercepts other API traffic.

  router.get("/openapi.json", requireAdmin, (_req, res) => {
    res.setHeader("Cache-Control", "private, max-age=300");
    res.status(200).json(buildOpenApi(services));
  });

  router.get("/docs", requireAdmin, (_req, res) => {
    res.setHeader("Cache-Control", "private, max-age=300");
    res.type("html").send(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>SHONAX API v1</title>
<style>
:root{color-scheme:light}body{font-family:system-ui,-apple-system,sans-serif;margin:0;background:#F8F7F2;color:#202824}
main{max-width:920px;margin:0 auto;padding:40px 20px}header{border-bottom:1px solid #e5e9e6;padding-bottom:20px;margin-bottom:28px}
h1{color:#103D32;margin:0 0 8px;font-size:30px;letter-spacing:-.03em}p{line-height:1.7;color:#5f6a64}
code{background:#fff;border:1px solid #e5e9e6;border-radius:6px;padding:2px 6px;color:#103D32}
section{background:#fff;border:1px solid #e5e9e6;border-radius:16px;padding:20px;margin:0 0 16px}
h2{font-size:16px;margin:0 0 12px;color:#103D32}ul{margin:0;padding-left:20px;line-height:2}li{color:#4e5a54}
a{color:#103D32;font-weight:600}.badge{display:inline-block;background:#103D32;color:#fff;border-radius:999px;padding:3px 10px;font-size:11px;letter-spacing:.08em;text-transform:uppercase}
</style>
</head>
<body><main>
<header><span class="badge">SHONAX API v1</span><h1>Shared backend documentation</h1>
<p>The machine-readable OpenAPI document is available at <a href="/api/v1/openapi.json"><code>/api/v1/openapi.json</code></a>.</p></header>
<section><h2>Authentication</h2><p>Send an administrator access token as <code>Authorization: Bearer &lt;token&gt;</code>. The service verifies the token, checks email verification, then resolves the role from server-controlled records. Client-supplied roles are ignored.</p></section>
<section><h2>Payment safety</h2><p>Payments become successful only through server-side verification or an authenticated payment-notification signature. Browser redirects and client status fields are never trusted. Notification events are deduplicated before processing.</p></section>
<section><h2>Response envelope</h2><p>Success: <code>{ "data": ..., "meta": { "requestId": "..." } }</code>. Failure: <code>{ "error": { "code", "message" }, "requestId": "..." }</code>.</p></section>
<section><h2>Provider status</h2><p>Selected provider: <code>${services.provider.name}</code>. Configured: <code>${services.provider.configured ? "yes" : "no"}</code>. When unconfigured, payment initialization and webhooks fail closed.</p></section>
</main></body></html>`);
  });

  return router;
}
