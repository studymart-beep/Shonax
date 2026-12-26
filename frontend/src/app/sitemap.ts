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
    { url: getSeoUrl("/payment-links") },
    { url: getSeoUrl("/custom-forms") },
    { url: getSeoUrl("/small-business-payment-links") },
    { url: getSeoUrl("/online-payment-collection") },
    { url: getSeoUrl("/blog/create-payment-link") },
  ];
}
