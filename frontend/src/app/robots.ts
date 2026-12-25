import type { MetadataRoute } from "next";
import { getSeoOrigin } from "@/lib/seo";

/**
 * Crawling hints only — never an access-control mechanism. All private routes
 * remain protected by server-side authentication and noindex metadata.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/_next/static/", "/googleba69ea99c10b37f8.html"],
      disallow: [
        "/dashboard",
        "/admin",
        "/api/",
        "/auth/",
        "/p/",
        "/pay/",
        "/login",
        "/signup",
        "/forgot-password",
        "/reset-password",
        "/verify-email",
      ],
    },
    sitemap: `${getSeoOrigin()}/sitemap.xml`,
  };
}
