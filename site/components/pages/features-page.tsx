import Image from "next/image";
import type { SiteCopy } from "@/lib/messages/types";
import { PageHeading } from "@/components/page-heading";
import { PageLink } from "@/components/page-link";
import type { Locale } from "@/lib/i18n";

export function FeaturesPage({
  locale,
  copy,
}: {
  locale: Locale;
  copy: SiteCopy;
}) {
  return (
    <div className="page-stack">
      <PageHeading
        eyebrow={copy.nav.features}
        title={copy.features.title}
        lead={copy.features.intro}
      />

      <div className="evidence-grid">
        <article className="evidence-card">
          <span className="status-pill">{copy.home.featureCards[0].status}</span>
          <h2>{copy.features.workspacesTitle}</h2>
          <p>{copy.features.workspacesBody}</p>
          <figure>
            <Image
              src="/screenshots/home-1440x900.png"
              alt={copy.features.screenshotHomeAlt}
              width={1440}
              height={900}
              sizes="(max-width: 760px) 92vw, (max-width: 1100px) 45vw, 500px"
            />
            <figcaption>{copy.features.captureNote}</figcaption>
          </figure>
        </article>

        <article className="evidence-card">
          <span className="status-pill">{copy.home.featureCards[1].status}</span>
          <h2>{copy.features.customizationTitle}</h2>
          <p>{copy.features.customizationBody}</p>
          <figure>
            <Image
              src="/screenshots/theme-library.png"
              alt={copy.features.screenshotSettingsAlt}
              width={1440}
              height={900}
              sizes="(max-width: 760px) 92vw, (max-width: 1100px) 45vw, 500px"
            />
            <figcaption>{copy.features.captureNote}</figcaption>
          </figure>
        </article>

        <article className="evidence-card evidence-card-wide">
          <span className="status-pill">{copy.home.featureCards[2].status}</span>
          <h2>{copy.features.researchTitle}</h2>
          <p>{copy.features.researchBody}</p>
          <figure className="research-figure">
            <Image
              src="/screenshots/research.png"
              alt={copy.features.screenshotResearchAlt}
              width={440}
              height={900}
              sizes="(max-width: 760px) 75vw, 320px"
            />
            <figcaption>{copy.features.captureNote}</figcaption>
          </figure>
        </article>
      </div>

      <div className="page-cta">
        <PageLink locale={locale} page="downloads" className="button button-primary">
          {copy.features.nextAction}
        </PageLink>
      </div>
    </div>
  );
}
