import {
  resolveApiBaseUrl,
  type ApiBaseEnv,
  type ApiBaseUrlConfig,
} from "./config.ts";

export type ApiConfigCheck = {
  /** Configuration used by server components and server actions. */
  server: ApiBaseUrlConfig;
  /** Configuration inlined into the browser bundle for guest checkout. */
  public: ApiBaseUrlConfig;
  /** Human-readable problems that make the deployment incomplete. */
  problems: string[];
};

/**
 * Validate the API configuration for a deployment.
 *
 * This is shared by the pre-build script and `next.config.ts` so a Vercel
 * production build fails instead of shipping a dashboard that can only render
 * "not configured" states. It is intentionally pure so it can be unit tested.
 */
export function checkApiConfig(env: ApiBaseEnv): ApiConfigCheck {
  const server = resolveApiBaseUrl({
    SHONAX_API_URL: env.SHONAX_API_URL,
    NEXT_PUBLIC_API_URL: env.NEXT_PUBLIC_API_URL,
  });
  const publicConfig = resolveApiBaseUrl({
    NEXT_PUBLIC_API_URL: env.NEXT_PUBLIC_API_URL,
  });

  const problems: string[] = [];

  if (server.status === "invalid") {
    problems.push(
      `SHONAX_API_URL/NEXT_PUBLIC_API_URL is invalid: ${server.source}. Use an absolute http(s) URL.`,
    );
  }

  if (publicConfig.status === "invalid") {
    problems.push(
      "NEXT_PUBLIC_API_URL is invalid. Use an absolute http(s) URL.",
    );
  }

  if (server.status === "missing") {
    problems.push(
      "SHONAX_API_URL (or NEXT_PUBLIC_API_URL) is missing. Server-side dashboard requests have no backend.",
    );
  }

  if (publicConfig.status === "missing") {
    problems.push(
      "NEXT_PUBLIC_API_URL is missing. Guest checkout cannot reach the backend from the browser.",
    );
  }

  return { server, public: publicConfig, problems };
}
