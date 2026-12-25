import test from "node:test";
import assert from "node:assert/strict";
import { safeRedirectPath, safeReturnToPath } from "../src/lib/routes.ts";
import {
  buildContentSecurityPolicy,
  buildSecurityHeaders,
} from "../src/lib/security-headers.ts";

test("safeRedirectPath accepts same-site paths with query and hash", () => {
  assert.equal(safeRedirectPath("/dashboard"), "/dashboard");
  assert.equal(
    safeRedirectPath("/dashboard/payment-links?tab=active#top"),
    "/dashboard/payment-links?tab=active#top",
  );
});

test("safeRedirectPath rejects open-redirect and bypass payloads", () => {
  const fallback = "/dashboard";
  const payloads = [
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "/%09/evil.example",
    "/%0d%0aLocation:%20https://evil.example",
    "/%5cevil.example",
    "/%2f%2fevil.example",
    "/\t/evil.example",
    "javascript:alert(1)",
    "/%E0%A4%A",
    "",
    undefined,
    null,
  ];
  for (const payload of payloads) {
    assert.equal(
      safeRedirectPath(payload, fallback),
      fallback,
      `expected ${String(payload)} to be rejected`,
    );
  }
});

test("safeReturnToPath only keeps the allowed dashboard section", () => {
  assert.equal(
    safeReturnToPath(
      "/dashboard/payment-links/abc?tab=payments",
      "/dashboard/payment-links",
      "/dashboard/payment-links",
    ),
    "/dashboard/payment-links/abc?tab=payments",
  );
  assert.equal(
    safeReturnToPath(
      "/dashboard/settings",
      "/dashboard/payment-links",
      "/dashboard/payment-links",
    ),
    "/dashboard/payment-links",
  );
  assert.equal(
    safeReturnToPath(
      "//evil.example/dashboard/payment-links",
      "/dashboard/payment-links",
      "/dashboard/payment-links",
    ),
    "/dashboard/payment-links",
  );
});

test("production CSP restricts sources and enables HSTS", () => {
  const env = {
    NODE_ENV: "production",
    VERCEL_ENV: "production",
    SHONAX_API_URL: "https://shonax.onrender.com",
    NEXT_PUBLIC_API_URL: "https://shonax.onrender.com",
    NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
  };
  const csp = buildContentSecurityPolicy(env);
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /base-uri 'self'/);
  assert.match(csp, /form-action 'self'/);
  assert.match(csp, /connect-src [^;]*https:\/\/shonax\.onrender\.com/);
  assert.match(csp, /connect-src [^;]*https:\/\/example\.supabase\.co/);
  assert.match(csp, /connect-src [^;]*wss:\/\/example\.supabase\.co/);
  assert.match(csp, /connect-src [^;]*https:\/\/\*\.r2\.dev/);
  assert.match(csp, /upgrade-insecure-requests/);
  assert.doesNotMatch(csp, /unsafe-eval/);
  assert.doesNotMatch(csp, /localhost/);

  const headers = new Map(
    buildSecurityHeaders(env).map((header) => [
      header.key.toLowerCase(),
      header.value,
    ]),
  );
  assert.match(
    headers.get("strict-transport-security") ?? "",
    /max-age=31536000; includeSubDomains/,
  );
  assert.equal(headers.get("x-content-type-options"), "nosniff");
  assert.equal(headers.get("x-frame-options"), "DENY");
  assert.equal(
    headers.get("referrer-policy"),
    "strict-origin-when-cross-origin",
  );
  assert.match(
    headers.get("permissions-policy") ?? "",
    /camera=\(\).*microphone=\(\).*geolocation=\(\)/,
  );
  assert.equal(
    headers.get("cross-origin-opener-policy"),
    "same-origin-allow-popups",
  );
});

test("development headers keep localhost websocket support and skip HSTS", () => {
  const headers = buildSecurityHeaders({ NODE_ENV: "development" });
  const map = new Map(
    headers.map((header) => [header.key.toLowerCase(), header.value]),
  );
  assert.equal(map.has("strict-transport-security"), false);
  assert.doesNotMatch(map.get("content-security-policy") ?? "", /upgrade-insecure/);
  assert.match(map.get("content-security-policy") ?? "", /ws:\/\/localhost:\*/);
});
