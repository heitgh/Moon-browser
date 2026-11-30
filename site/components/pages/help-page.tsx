import type { Locale } from "@/lib/i18n";
import type { SiteCopy } from "@/lib/messages/types";
import { PageHeading } from "@/components/page-heading";
import { PageLink } from "@/components/page-link";

const repositoryUrl = "https://github.com/heitgh/Moon-browser";

export function HelpPage({ locale, copy }: { locale: Locale; copy: SiteCopy }) {
  return (
    <div className="page-stack">
      <PageHeading eyebrow={copy.nav.help} title={copy.help.title} lead={copy.help.intro} />
      <div className="help-sections">
        <section className="prose-card">
          <h2>{copy.help.installTitle}</h2>
          <p>{copy.help.installBody}</p>
          <PageLink locale={locale} page="downloads" className="text-link">
            {copy.help.downloadsAction}
          </PageLink>
        </section>
        <section className="prose-card">
          <h2>{copy.help.safetyTitle}</h2>
          <p>{copy.help.safetyBody}</p>
        </section>
        <section className="prose-card">
          <h2>{copy.help.bugTitle}</h2>
          <p>{copy.help.bugBody}</p>
          <a href={`${repositoryUrl}/issues`} target="_blank" rel="noopener noreferrer">
            {copy.contribute.issuesAction}
          </a>
          <p className="small-note">{copy.help.noHelpdesk}</p>
        </section>
        <section className="prose-card">
          <h2>{copy.help.securityTitle}</h2>
          <p>{copy.help.securityBody}</p>
          <a href={`${repositoryUrl}/blob/main/SECURITY.md`} target="_blank" rel="noopener noreferrer">
            SECURITY.md
          </a>
        </section>
      </div>
    </div>
  );
}
