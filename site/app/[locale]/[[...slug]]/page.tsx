import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { PageTransition } from "@/components/page-transition";
import { AboutPage } from "@/components/pages/about-page";
import { ContributePage } from "@/components/pages/contribute-page";
import { DownloadsPage } from "@/components/pages/downloads-page";
import { FeaturesPage } from "@/components/pages/features-page";
import { HelpPage } from "@/components/pages/help-page";
import { HomePage } from "@/components/pages/home-page";
import { LegalPage } from "@/components/pages/legal-page";
import { ReleasesPage } from "@/components/pages/releases-page";
import { SoftwareSchema } from "@/components/software-schema";
import { getPageKey, getPageParams, getPagePath, isLocale, locales, type Locale } from "@/lib/i18n";
import { getReleaseCatalog } from "@/lib/release-catalog";
import { getMessages } from "@/lib/messages";
import { getSiteOrigin, isSearchIndexable } from "@/lib/site-url";

interface PageProps {
  params: Promise<{ locale: string; slug?: string[] }>;
}

export const dynamicParams = false;
export const revalidate = 3600;

export function generateStaticParams() {
  return getPageParams();
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale: rawLocale, slug } = await params;
  if (!isLocale(rawLocale)) return {};

  const locale: Locale = rawLocale;
  const page = getPageKey(locale, slug);
  if (!page) return {};

  const copy = getMessages(locale);
  const pageMeta = copy.meta[page];
  const origin = getSiteOrigin();
  const indexable = isSearchIndexable();
  const alternates = origin
    ? {
        canonical: `${origin}${getPagePath(locale, page)}`,
        languages: {
          ...Object.fromEntries(
            locales.map((targetLocale) => [
              targetLocale,
              `${origin}${getPagePath(targetLocale, page)}`,
            ]),
          ),
          "x-default": `${origin}${getPagePath("pt-BR", page)}`,
        },
      }
    : undefined;
  const socialImage = origin
    ? `${origin}/screenshots/home-1440x900.png`
    : undefined;

  return {
    title: pageMeta.title,
    description: pageMeta.description,
    alternates,
    robots: {
      index: indexable,
      follow: indexable,
      googleBot: { index: indexable, follow: indexable },
    },
    openGraph: origin
      ? {
          type: "website",
          siteName: "Moon Browser",
          title: pageMeta.title,
          description: pageMeta.description,
          url: `${origin}${getPagePath(locale, page)}`,
          images: socialImage
            ? [{ url: socialImage, width: 1440, height: 900, alt: copy.home.captureAlt }]
            : [],
        }
      : undefined,
    twitter: origin
      ? {
          card: "summary_large_image",
          title: pageMeta.title,
          description: pageMeta.description,
          images: socialImage ? [socialImage] : [],
        }
      : undefined,
  };
}

export default async function LocalizedPage({ params }: PageProps) {
  const { locale: rawLocale, slug } = await params;
  if (!isLocale(rawLocale)) notFound();

  const locale = rawLocale;
  const page = getPageKey(locale, slug);
  if (!page) notFound();

  const copy = getMessages(locale);
  let content: ReactNode;

  switch (page) {
    case "home": {
      const catalog = await getReleaseCatalog();
      content = (
        <>
          <SoftwareSchema copy={copy} release={catalog.releases[0]} url={getSiteOrigin()} />
          <HomePage locale={locale} copy={copy} catalog={catalog} />
        </>
      );
      break;
    }
    case "features":
      content = <FeaturesPage locale={locale} copy={copy} />;
      break;
    case "downloads": {
      const catalog = await getReleaseCatalog();
      content = (
        <DownloadsPage
          locale={locale}
          copy={copy}
          catalog={catalog}
        />
      );
      break;
    }
    case "releases": {
      const catalog = await getReleaseCatalog();
      content = <ReleasesPage locale={locale} copy={copy} catalog={catalog} />;
      break;
    }
    case "about":
      content = <AboutPage locale={locale} copy={copy} />;
      break;
    case "contribute":
      content = <ContributePage copy={copy} />;
      break;
    case "help":
      content = <HelpPage locale={locale} copy={copy} />;
      break;
    case "privacy":
    case "terms":
    case "cookies":
    case "licenses":
    case "brand":
      content = <LegalPage locale={locale} copy={copy} page={page} />;
      break;
    default: {
      const exhaustiveCheck: never = page;
      return exhaustiveCheck;
    }
  }

  return (
    <PageTransition pageId={`${locale}:${page}`}>
      {content}
    </PageTransition>
  );
}
