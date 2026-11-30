import { localeLabels, type Locale, type PageKey } from "@/lib/i18n";
import type { SiteCopy } from "@/lib/messages/types";
import { PageLink } from "@/components/page-link";

interface SiteFooterProps {
  locale: Locale;
  copy: SiteCopy;
}

const repositoryUrl = "https://github.com/heitgh/Moon-browser";

export function SiteFooter({ locale, copy }: SiteFooterProps) {
  const projectLinks: Array<{ page: PageKey; label: string }> = [
    { page: "about", label: copy.nav.about },
    { page: "contribute", label: copy.nav.contribute },
    { page: "help", label: copy.nav.help },
  ];
  const resourceLinks: Array<{ page: PageKey; label: string }> = [
    { page: "features", label: copy.nav.features },
    { page: "downloads", label: copy.nav.downloads },
    { page: "releases", label: copy.nav.releases },
  ];
  const legalLinks: Array<{ page: PageKey; label: string }> = [
    { page: "privacy", label: copy.legal.privacy.title },
    { page: "terms", label: copy.legal.terms.title },
    { page: "cookies", label: copy.legal.cookies.title },
    { page: "licenses", label: copy.legal.licenses.title },
    { page: "brand", label: copy.legal.brand.title },
  ];

  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div className="footer-brand">
          <PageLink locale={locale} page="home" className="footer-wordmark">
            <span translate="no">Moon Browser</span>
          </PageLink>
          <p>{copy.footer.tagline}</p>
          <a href={repositoryUrl} target="_blank" rel="noopener noreferrer">
            {copy.footer.github}
          </a>
        </div>

        <FooterLinkGroup title={copy.footer.project} links={projectLinks} locale={locale} />
        <FooterLinkGroup title={copy.footer.resources} links={resourceLinks} locale={locale} />
        <FooterLinkGroup title={copy.footer.legal} links={legalLinks} locale={locale} />
      </div>

      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} {copy.footer.rights}</span>
        <span>{copy.footer.license}</span>
        <span lang={locale}>{localeLabels[locale]}</span>
      </div>
    </footer>
  );
}

function FooterLinkGroup({
  title,
  links,
  locale,
}: {
  title: string;
  links: Array<{ page: PageKey; label: string }>;
  locale: Locale;
}) {
  return (
    <section className="footer-link-group" aria-label={title}>
      <h2>{title}</h2>
      <ul>
        {links.map((link) => (
          <li key={link.page}>
            <PageLink locale={locale} page={link.page}>
              {link.label}
            </PageLink>
          </li>
        ))}
      </ul>
    </section>
  );
}
