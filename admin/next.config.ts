import type { NextConfig } from "next";
import { buildSecurityHeaders } from "./src/lib/security-headers.ts";

/**
 * Fail a Vercel production build when required configuration is missing
 * or invalid, so the admin console cannot be deployed disconnected
 * from the shared backend or Supabase auth.
 */
if (process.env.VERCEL_ENV === "production") {
  const problems: string[] = [];

  const apiUrl =
    process.env.SHONAX_API_URL?.trim() ||
    process.env.NEXT_PUBLIC_API_URL?.trim() ||
    "";

  if (!apiUrl) {
    problems.push(
      "SHONAX_API_URL (or NEXT_PUBLIC_API_URL) is missing. Set it in the Vercel project, then redeploy.",
    );
  } else {
    try {
      new URL(apiUrl);
    } catch {
      problems.push(
        `SHONAX_API_URL (or NEXT_PUBLIC_API_URL) is not a valid URL: "${apiUrl}". Set a valid backend base URL, then redeploy.`,
      );
    }
  }

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()) {
    problems.push(
      "NEXT_PUBLIC_SUPABASE_URL is missing. Set it in the Vercel project, then redeploy.",
    );
  }

  if (problems.length > 0) {
    throw new Error(
      [
        "[shonax-admin] Production configuration is incomplete.",
        ...problems.map((problem) => `- ${problem}`),
      ].join("\n"),
    );
  }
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
