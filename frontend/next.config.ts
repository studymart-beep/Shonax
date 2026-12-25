import type { NextConfig } from "next";
import { checkApiConfig } from "./src/lib/api/config-check.ts";
import { buildSecurityHeaders } from "./src/lib/security-headers.ts";
import { resolveSiteUrl } from "./src/lib/site-url.ts";

/**
 * Fail a Vercel production build when the shared API URL is missing or invalid.
 *
 * `frontend/scripts/check-api-config.ts` runs through `prebuild`, but Vercel's
 * Next.js preset does not always execute npm lifecycle scripts. Enforcing the
 * same check while loading the Next config guarantees a deployment cannot be
 * published with Dashboard/Customers/Payment Links permanently disconnected.
 */
const apiConfig = checkApiConfig({
  SHONAX_API_URL: process.env.SHONAX_API_URL,
  NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
});
const isVercelProduction =
  process.env.VERCEL === "1" && process.env.VERCEL_ENV === "production";

const siteUrlConfig = resolveSiteUrl({
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
});

if (isVercelProduction && siteUrlConfig.status !== "configured") {
  throw new Error(
    [
      "[shonax] Production site URL configuration is incomplete.",
      "- NEXT_PUBLIC_SITE_URL is missing or invalid.",
      "Set NEXT_PUBLIC_SITE_URL=https://shonax.vercel.app in the Vercel project, then redeploy. Shareable /pay/... links are built from this value.",
    ].join("\n"),
  );
}

if (isVercelProduction && apiConfig.problems.length > 0) {
  throw new Error(
    [
      "[shonax] Production API configuration is incomplete.",
      ...apiConfig.problems.map((problem) => `- ${problem}`),
      "Set SHONAX_API_URL and NEXT_PUBLIC_API_URL in the Vercel project, then redeploy.",
    ].join("\n"),
  );
}

const securityHeaders = buildSecurityHeaders({
  NODE_ENV: process.env.NODE_ENV,
  VERCEL_ENV: process.env.VERCEL_ENV,
  SHONAX_API_URL: process.env.SHONAX_API_URL,
  NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
});

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  transpilePackages: ["@shonax/backend"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
