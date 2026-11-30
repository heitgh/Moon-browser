import { pageKeys, getPagePath, type Locale, type PageKey } from "@/lib/i18n";

export function getSiteOrigin(): string | null {
  const configured = process.env.MOON_WEB_BASE_URL?.trim();
  const candidate = configured;

  if (!candidate) return null;

  try {
    const url = new URL(candidate);
    const secure = url.protocol === "https:";
    const localDevelopment =
      process.env.NODE_ENV !== "production" &&
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(url.hostname);

    if (
      (!secure && !localDevelopment) ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    ) {
      return null;
    }

    return url.origin;
  } catch {
    return null;
  }
}

export function isSearchIndexable(): boolean {
  return (
    process.env.NODE_ENV === "production" &&
    process.env.VERCEL_ENV !== "preview" &&
    getSiteOrigin() !== null
  );
}

export function getAlternateLanguageUrls(
  origin: string,
  page: PageKey,
): Record<string, string> {
  const languages: Record<string, string> = {};
  const languageLocales: Record<Locale, string> = {
    "pt-BR": "pt-BR",
    en: "en",
    es: "es",
  };

  for (const locale of Object.keys(languageLocales) as Locale[]) {
    languages[languageLocales[locale]] = `${origin}${getPagePath(locale, page)}`;
  }

  languages["x-default"] = `${origin}${getPagePath("pt-BR", page)}`;
  return languages;
}

export function getPublicPageUrls(origin: string) {
  return pageKeys.flatMap((page) =>
    (["pt-BR", "en", "es"] as const).map((locale) => ({
      url: `${origin}${getPagePath(locale, page)}`,
      page,
      locale,
    })),
  );
}
