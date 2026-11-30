import type { MetadataRoute } from "next";
import { getPagePath, locales, pageKeys } from "@/lib/i18n";
import { getSiteOrigin, isSearchIndexable } from "@/lib/site-url";

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = getSiteOrigin();
  if (!origin || !isSearchIndexable()) return [];

  return locales.flatMap((locale) =>
    pageKeys.map((page) => ({
      url: `${origin}${getPagePath(locale, page)}`,
    })),
  );
}
