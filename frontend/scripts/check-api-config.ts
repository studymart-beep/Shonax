/**
 * Pre-build guard for the shared API configuration.
 *
 * A missing API URL used to produce a successfully built deployment whose
 * dashboard only showed "not configured". This guard fails a Vercel production
 * build early with the exact variable names, while only warning in local/CI
 * builds so the app can still be compiled without a live backend.
 *
 * `next.config.ts` also enforces this during a Vercel production build, because
 * Vercel does not always invoke the `prebuild` lifecycle script.
 */
import { loadEnvConfig } from "@next/env";
import { checkApiConfig } from "../src/lib/api/config-check";

loadEnvConfig(process.cwd());

const { server, public: publicConfig, problems } = checkApiConfig({
  SHONAX_API_URL: process.env.SHONAX_API_URL,
  NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
});

const isVercelProduction =
  process.env.VERCEL === "1" && process.env.VERCEL_ENV === "production";
const hasInvalidValue =
  server.status === "invalid" || publicConfig.status === "invalid";

if (problems.length === 0) {
  console.log(
    `[shonax] API base URL: ${server.baseUrl} (source: ${server.source}); browser fallback configured.`,
  );
  process.exit(0);
}

const detail = problems.map((problem) => `- ${problem}`).join("\n");

if (isVercelProduction || hasInvalidValue) {
  console.error(
    `[shonax] Production API configuration is incomplete.\n${detail}\nSet the variables in Vercel and redeploy.`,
  );
  process.exit(1);
}

console.warn(
  `[shonax] Shared API is not fully configured for this local build.\n${detail}`,
);
