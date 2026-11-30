import type { Locale } from "@/lib/i18n";
import type { SiteCopy } from "@/lib/messages/types";
import { PageHeading } from "@/components/page-heading";
import { PageLink } from "@/components/page-link";

const repositoryUrl = "https://github.com/heitgh/Moon-browser";
const licenseUrl = `${repositoryUrl}/blob/main/LICENSE`;

export function AboutPage({ locale, copy }: { locale: Locale; copy: SiteCopy }) {
  return (
    <div className="page-stack">
      <PageHeading eyebrow={copy.nav.about} title={copy.about.title} lead={copy.about.intro} />
      <div className="prose-grid">
        <section className="prose-card">
          <p className="eyebrow">01</p>
          <h2>{copy.about.projectTitle}</h2>
          <p>{copy.about.projectBody}</p>
        </section>
        <section className="prose-card">
          <p className="eyebrow">02</p>
          <h2>{copy.about.technologyTitle}</h2>
          <p>{copy.about.technologyBody}</p>
          <a href={repositoryUrl} target="_blank" rel="noopener noreferrer">{copy.common.repository}</a>
        </section>
        <section className="prose-card">
          <p className="eyebrow">03</p>
          <h2>{copy.about.licenseTitle}</h2>
          <p>{copy.about.licenseBody}</p>
          <a href={licenseUrl} target="_blank" rel="noopener noreferrer">LICENSE · MIT</a>
        </section>
      </div>
      <aside className="notice notice-caution">{copy.about.legalNote}</aside>
      <PageLink locale={locale} page="brand" className="text-link">
        {copy.legal.brand.title}
      </PageLink>
    </div>
  );
}
