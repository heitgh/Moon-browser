import type { SiteCopy } from "@/lib/messages/types";
import { PageHeading } from "@/components/page-heading";

const repositoryUrl = "https://github.com/heitgh/Moon-browser";

export function ContributePage({ copy }: { copy: SiteCopy }) {
  return (
    <div className="page-stack">
      <PageHeading eyebrow={copy.nav.contribute} title={copy.contribute.title} lead={copy.contribute.intro} />
      <div className="contribute-grid">
        <section className="prose-card">
          <span className="status-pill">GitHub</span>
          <h2>{copy.contribute.codeTitle}</h2>
          <p>{copy.contribute.codeBody}</p>
          <a href={`${repositoryUrl}/blob/main/CONTRIBUTING.md`} target="_blank" rel="noopener noreferrer">
            {copy.contribute.contributingAction}
          </a>
        </section>
        <section className="prose-card">
          <span className="status-pill">GitHub</span>
          <h2>{copy.contribute.translationTitle}</h2>
          <p>{copy.contribute.translationBody}</p>
          <a href={repositoryUrl} target="_blank" rel="noopener noreferrer">
            {copy.common.repository}
          </a>
        </section>
        <section className="prose-card">
          <span className="status-pill">{copy.common.official}</span>
          <h2>{copy.contribute.reportTitle}</h2>
          <p>{copy.contribute.reportBody}</p>
          <a href={`${repositoryUrl}/issues`} target="_blank" rel="noopener noreferrer">
            {copy.contribute.issuesAction}
          </a>
        </section>
      </div>
      <p className="notice notice-caution">{copy.contribute.noFundraising}</p>
    </div>
  );
}
