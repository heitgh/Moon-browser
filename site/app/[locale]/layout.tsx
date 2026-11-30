import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { AccessibilityTools, SitePreferencesProvider } from "@/components/site-preferences";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getPagePath, locales, pageKeys, type Locale, type PageKey, isLocale } from "@/lib/i18n";
import { getMessages } from "@/lib/messages";
import { getSiteOrigin } from "@/lib/site-url";
import "../globals.css";

interface LayoutProps {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}

export const dynamicParams = false;

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: LayoutProps): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale = isLocale(rawLocale) ? rawLocale : "pt-BR";
  const copy = getMessages(locale);
  const origin = getSiteOrigin();

  return {
    metadataBase: origin ? new URL(origin) : undefined,
    applicationName: "Moon Browser",
    title: {
      default: copy.meta.home.title,
      template: `%s · Moon Browser`,
    },
    description: copy.meta.home.description,
    icons: { icon: "/icon.svg" },
    referrer: "strict-origin-when-cross-origin",
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0b0c12" },
    { media: "(prefers-color-scheme: light)", color: "#f7f6fb" },
  ],
};

export default async function LocaleLayout({ children, params }: LayoutProps) {
  const { locale: rawLocale } = await params;
  if (!isLocale(rawLocale)) notFound();

  const locale: Locale = rawLocale;
  const copy = getMessages(locale);
  const paths = Object.fromEntries(
    locales.map((targetLocale) => [
      targetLocale,
      Object.fromEntries(
        pageKeys.map((page) => [page, getPagePath(targetLocale, page)]),
      ),
    ]),
  ) as Record<Locale, Record<PageKey, string>>;

  return (
    <html lang={locale}>
      <body>
        <SitePreferencesProvider>
          <a className="skip-link" href="#main-content">
            {copy.nav.skip}
          </a>
          <SiteHeader
            locale={locale}
            copy={{ nav: copy.nav }}
            paths={paths}
            preferences={
              <AccessibilityTools copy={copy.accessibility} locale={locale} />
            }
          />
          {children}
          <SiteFooter locale={locale} copy={copy} />
        </SitePreferencesProvider>
      </body>
    </html>
  );
}
