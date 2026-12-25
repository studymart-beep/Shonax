import type { Metadata } from "next";
import { normalizeSiteUrl } from "@/lib/site-url";

/**
 * Canonical production HTTPS origin for SHONAX public SEO surfaces.
 * Preview and local builds resolve to this origin so preview URLs are never
 * published in canonical tags, robots.txt, sitemap.xml or structured data.
 */
export const PRODUCTION_SITE_URL = "https://shonax.vercel.app";

export function getSeoOrigin(): string {
  const configured = normalizeSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);
  if (!configured) return PRODUCTION_SITE_URL;
  return new URL(configured).origin.replace(/^http:\/\//, "https://");
}

export function getSeoUrl(path = "/"): string {
  const origin = getSeoOrigin();
  if (path === "/") return origin;
  return `${origin}${path.startsWith("/") ? path : `/${path}`}`;
}

type PublicPageSeo = {
  /** Rendered through the "%s | SHONAX" root title template. */
  title: string;
  description: string;
  path: string;
  /** Optional Open Graph / Twitter title (defaults to the page title). */
  ogTitle?: string;
};

/**
 * Shared metadata for indexable public pages: exactly one canonical per URL,
 * explicit index/follow directives, and page-specific social metadata.
 */
export function publicPageMetadata({
  title,
  description,
  path,
  ogTitle,
}: PublicPageSeo): Metadata {
  const url = getSeoUrl(path);
  const socialTitle = ogTitle ?? title;

  return {
    title,
    description,
    alternates: { canonical: url },
    robots: { index: true, follow: true },
    openGraph: {
      title: socialTitle,
      description,
      url,
      siteName: "SHONAX",
      type: "website",
      locale: "en_NG",
    },
    twitter: {
      card: "summary",
      title: socialTitle,
      description,
    },
  };
}

/**
 * Truthful Organization and WebSite structured data only.
 * No address, contact point, logo, ratings, reviews, prices, awards,
 * capabilities beyond the published terms/privacy, or SearchAction.
 */
export function getHomeStructuredData() {
  const origin = getSeoOrigin();
  const organizationId = `${origin}/#organization`;

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": organizationId,
        name: "SHONAX",
        url: origin,
        description:
          "SHONAX is a payment collection platform for creating payment links and custom payment forms, with payment records in a dashboard. Online payments are processed by Paystack.",
      },
      {
        "@type": "WebSite",
        "@id": `${origin}/#website`,
        url: origin,
        name: "SHONAX",
        description:
          "Create payment links and custom payment forms, accept payments online in Nigeria in Naira and track payment records with SHONAX.",
        inLanguage: "en",
        publisher: { "@id": organizationId },
      },
    ],
  };
}
