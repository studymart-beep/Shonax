import { describe, expect, it } from "vitest";
import {
  buildContentSecurityPolicy,
  buildSecurityHeaders,
} from "../src/lib/security-headers";

const productionEnv = {
  NODE_ENV: "production",
  VERCEL_ENV: "production",
  SHONAX_API_URL: "https://shonax.onrender.com",
  NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
};

describe("admin security headers", () => {
  it("builds a strict CSP scoped to the admin API and Supabase", () => {
    const csp = buildContentSecurityPolicy(productionEnv);
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("connect-src");
    expect(csp).toContain("https://shonax.onrender.com");
    expect(csp).toContain("https://example.supabase.co");
    expect(csp).toContain("wss://example.supabase.co");
    expect(csp).toContain("upgrade-insecure-requests");
    expect(csp).not.toContain("r2.dev");
    expect(csp).not.toContain("unsafe-eval");
  });

  it("emits HSTS and protective headers in production", () => {
    const headers = new Map(
      buildSecurityHeaders(productionEnv).map((header) => [
        header.key.toLowerCase(),
        header.value,
      ]),
    );
    expect(headers.get("strict-transport-security")).toContain(
      "max-age=31536000",
    );
    expect(headers.get("x-content-type-options")).toBe("nosniff");
    expect(headers.get("x-frame-options")).toBe("DENY");
    expect(headers.get("referrer-policy")).toBe("no-referrer");
    expect(headers.get("permissions-policy")).toContain("camera=()");
  });

  it("omits HSTS outside production", () => {
    const headers = buildSecurityHeaders({ NODE_ENV: "development" });
    expect(
      headers.some((header) => header.key === "Strict-Transport-Security"),
    ).toBe(false);
  });
});
