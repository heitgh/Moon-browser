export const locales = ["pt-BR", "en", "es"] as const;
export type Locale = (typeof locales)[number];

export const DEFAULT_LOCALE: Locale = "pt-BR";

export const pageKeys = [
  "home",
  "features",
  "downloads",
  "releases",
  "about",
  "contribute",
  "help",
  "privacy",
  "terms",
  "cookies",
  "licenses",
  "brand",
] as const;

export type PageKey = (typeof pageKeys)[number];

export const localeLabels: Record<Locale, string> = {
  "pt-BR": "Português (Brasil)",
  en: "English",
  es: "Español",
};

const pageSegments = {
  "pt-BR": {
    home: [],
    features: ["recursos"],
    downloads: ["downloads"],
    releases: ["versoes"],
    about: ["sobre"],
    contribute: ["contribuir"],
    help: ["ajuda"],
    privacy: ["legal", "privacidade"],
    terms: ["legal", "termos"],
    cookies: ["legal", "cookies"],
    licenses: ["legal", "licencas"],
    brand: ["legal", "marca"],
  },
  en: {
    home: [],
    features: ["features"],
    downloads: ["downloads"],
    releases: ["releases"],
    about: ["about"],
    contribute: ["contribute"],
    help: ["help"],
    privacy: ["legal", "privacy"],
    terms: ["legal", "terms"],
    cookies: ["legal", "cookies"],
    licenses: ["legal", "licenses"],
    brand: ["legal", "brand"],
  },
  es: {
    home: [],
    features: ["funciones"],
    downloads: ["descargas"],
    releases: ["versiones"],
    about: ["acerca"],
    contribute: ["contribuir"],
    help: ["ayuda"],
    privacy: ["legal", "privacidad"],
    terms: ["legal", "terminos"],
    cookies: ["legal", "cookies"],
    licenses: ["legal", "licencias"],
    brand: ["legal", "marca"],
  },
} satisfies Record<Locale, Record<PageKey, string[]>>;

export function isLocale(value: string): value is Locale {
  return locales.some((locale) => locale === value);
}

export function getPageSegments(locale: Locale, page: PageKey): string[] {
  return pageSegments[locale][page];
}

export function getPagePath(locale: Locale, page: PageKey): string {
  const segments = getPageSegments(locale, page);
  return `/${locale}${segments.length > 0 ? `/${segments.join("/")}` : ""}`;
}

export function getPageKey(
  locale: Locale,
  segments: string[] | undefined,
): PageKey | null {
  const normalized = (segments ?? []).join("/");
  return (
    pageKeys.find(
      (page) => pageSegments[locale][page].join("/") === normalized,
    ) ?? null
  );
}

export function getPageParams() {
  return locales.flatMap((locale) =>
    pageKeys.map((page) => ({
      locale,
      slug: getPageSegments(locale, page),
    })),
  );
}
