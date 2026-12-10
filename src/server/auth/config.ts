/**
 * Lightweight auth constants shared by the server session layer and the proxy.
 *
 * This module must stay free of `next/headers`, React and database imports so
 * that it can be used from request-routing code (proxy/middleware) as well as
 * from server components.
 */

export const SESSION_COOKIE_NAME = "shonax_session";

/**
 * The development-only dashboard preview.
 *
 * This is not authentication. It lets the protected layouts be reviewed before
 * an identity provider exists. It can never be enabled in a production build.
 */
export function isDevelopmentPreviewEnabled(): boolean {
  return (
    process.env.NODE_ENV === "development" && process.env.SHONAX_PREVIEW !== "false"
  );
}
