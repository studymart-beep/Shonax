import type { MetadataRoute } from "next";
import { ROUTES } from "@/lib/routes";
import { getSeoOrigin, getSeoUrl } from "@/lib/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = getSeoOrigin();

  return [
    { url: origin },
    { url: getSeoUrl(ROUTES.download) },
    { url: getSeoUrl(ROUTES.privacy) },
    { url: getSeoUrl(ROUTES.terms) },
  ];
}
