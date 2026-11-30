"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { localeLabels, locales, pageKeys, type Locale, type PageKey } from "@/lib/i18n";
import type { SiteCopy } from "@/lib/messages/types";
import { MobileNavigation } from "@/components/mobile-navigation";

interface SiteHeaderProps {
  locale: Locale;
  copy: Pick<SiteCopy, "nav">;
  paths: Record<Locale, Record<PageKey, string>>;
  preferences: ReactNode;
}

const localeCodes: Record<Locale, string> = {
  "pt-BR": "PT",
  en: "EN",
  es: "ES",
};

export function SiteHeader({ locale, copy, paths, preferences }: SiteHeaderProps) {
  const pathname = usePathname();
  const languageMenuRef = useRef<HTMLDetailsElement>(null);
  const normalizedPath = pathname?.replace(/\/$/, "") || "/";
  const currentPage =
    pageKeys.find((page) => paths[locale][page] === normalizedPath) ?? "home";
  const items: Array<{ page: PageKey; label: string }> = [
    { page: "features", label: copy.nav.features },
    { page: "downloads", label: copy.nav.downloads },
    { page: "releases", label: copy.nav.releases },
    { page: "about", label: copy.nav.about },
    { page: "contribute", label: copy.nav.contribute },
    { page: "help", label: copy.nav.help },
  ];

  function closeLanguageMenu(event: MouseEvent<HTMLDetailsElement>) {
    if ((event.target as HTMLElement).closest("a")) {
      languageMenuRef.current?.removeAttribute("open");
    }
  }

  return (
    <header
      className="site-header"
      style={{ viewTransitionName: "site-header" } as CSSProperties}
    >
      <div className="site-header-inner">
        <Link
          href={paths[locale].home}
          className="brand-link"
          translate="no"
          aria-label="Moon Browser"
          aria-current={currentPage === "home" ? "page" : undefined}
          transitionTypes={["site-lateral"]}
        >
          <span className="brand-wordmark" aria-hidden="true" />
        </Link>

        <nav className="desktop-navigation" aria-label={copy.nav.primary}>
          {items.map((item) => (
            <Link
              key={item.page}
              href={paths[locale][item.page]}
              className="navigation-link"
              aria-current={currentPage === item.page ? "page" : undefined}
              transitionTypes={["site-lateral"]}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="header-actions">
          <details
            className="language-picker"
            ref={languageMenuRef}
            onClick={closeLanguageMenu}
          >
            <summary
              aria-label={`${localeCodes[locale]} · ${localeLabels[locale]} · ${copy.nav.language}`}
            >
              <span aria-hidden="true">{localeCodes[locale]}</span>
            </summary>
            <div className="language-menu">
              <span className="language-menu-label">{copy.nav.language}</span>
              {locales.map((option) => (
                <Link
                  key={option}
                  href={paths[option][currentPage]}
                  aria-current={locale === option ? "page" : undefined}
                  transitionTypes={["site-lateral"]}
                >
                  {localeLabels[option]}
                </Link>
              ))}
            </div>
          </details>

          {preferences}

          <Link
            href={paths[locale].downloads}
            className="button button-primary header-download"
            aria-current={currentPage === "downloads" ? "page" : undefined}
            transitionTypes={["site-lateral"]}
          >
            {copy.nav.downloads}
          </Link>

          <Link
            href={`/${locale}/account`}
            className="account-link"
            aria-current={normalizedPath === `/${locale}/account` ? "page" : undefined}
            transitionTypes={["site-lateral"]}
          >
            {copy.nav.account}
          </Link>

          <MobileNavigation label={copy.nav.menu}>
            {items.map((item) => (
              <Link
                key={item.page}
                href={paths[locale][item.page]}
                className="mobile-navigation-link"
                aria-current={currentPage === item.page ? "page" : undefined}
                transitionTypes={["site-lateral"]}
              >
                {item.label}
              </Link>
            ))}
            <Link
              href={`/${locale}/account`}
              className="mobile-navigation-link"
              aria-current={normalizedPath.startsWith(`/${locale}/account`) ? "page" : undefined}
              transitionTypes={["site-lateral"]}
            >
              {copy.nav.account}
            </Link>
          </MobileNavigation>
        </div>
      </div>
    </header>
  );
}
