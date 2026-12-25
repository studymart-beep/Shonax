import type { MetadataRoute } from "next";
import { ROUTES } from "@/lib/routes";
import { normalizeSiteUrl } from "@/lib/site-url";

/**
 * Configured production frontend URL. NEXT_PUBLIC_SITE_URL overrides it when
 * set to another HTTPS origin; local/development values are normalised to
 * HTTPS so the sitemap never publishes insecure or preview URLs.
 */
const PRODUCTION_SITE_URL = "https://shonax.vercel.app";

function getSitemapOrigin(): string {
  const configured = normalizeSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);
  if (!configured) return PRODUCTION_SITE_URL;
  return configured.replace(/^http:\/\//, "https://");
}

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = getSitemapOrigin();

  return [
    { url: origin },
    { url: `${origin}${ROUTES.download}` },
    { url: `${origin}${ROUTES.privacy}` },
    { url: `${origin}${ROUTES.terms}` },
  ];
}
