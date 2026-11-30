import Image from "next/image";
import type { Locale } from "@/lib/i18n";
import type { SiteCopy } from "@/lib/messages/types";
import type { ReleaseCatalog } from "@/lib/release-catalog";
import { PageLink } from "@/components/page-link";
import { ThemePreview } from "@/components/theme-preview";

const repositoryUrl = "https://github.com/heitgh/Moon-browser";

function formatDate(value: string | null, locale: Locale) {
  if (!value) return null;
  return new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(new Date(value));
}

export function HomePage({
  locale,
  copy,
  catalog,
}: {
  locale: Locale;
  copy: SiteCopy;
  catalog: ReleaseCatalog;
}) {
  const latestRelease = catalog.releases[0];

  return (
    <div className="page-stack">
      <section className="hero-section">
        <div className="hero-copy">
          <p className="eyebrow"><span className="eyebrow-mark" aria-hidden="true" />{copy.home.eyebrow}</p>
          <h1>{copy.home.title}</h1>
          <p className="hero-lead">{copy.home.lead}</p>
          <div className="hero-actions">
            <PageLink locale={locale} page="downloads" className="button button-primary">
              {copy.home.primaryAction}
            </PageLink>
            <PageLink locale={locale} page="about" className="button button-secondary">
              {copy.home.secondaryAction}
            </PageLink>
          </div>
          <div className="latest-release-note">
            <span className="status-dot" aria-hidden="true" />
            <span>
              {latestRelease ? (
                <>
                  <span>{copy.home.releaseLabel}</span>
                  <strong>{latestRelease.tag}</strong>
                  {formatDate(latestRelease.publishedAt, locale) ? (
                    <time dateTime={latestRelease.publishedAt ?? undefined}>
                      {formatDate(latestRelease.publishedAt, locale)}
                    </time>
                  ) : null}
                </>
              ) : copy.home.releaseUnavailable}
            </span>
          </div>
        </div>

        <figure className="hero-figure">
          <div className="screenshot-frame">
            <div className="screenshot-frame-bar" aria-hidden="true">
              <span />
              <span />
              <span />
              <span className="screenshot-frame-label" translate="no">Moon Browser</span>
            </div>
            <Image
              src="/screenshots/home-1440x900.png"
              alt={copy.home.captureAlt}
              width={1440}
              height={900}
              preload
              sizes="(max-width: 760px) 92vw, (max-width: 1200px) 54vw, 650px"
              className="hero-screenshot"
            />
          </div>
          <figcaption>{copy.home.captureCaption}</figcaption>
        </figure>
      </section>

      <section className="feature-overview" aria-labelledby="home-features-title">
        <div className="section-heading">
          <p className="eyebrow">{copy.home.featuresEyebrow}</p>
          <h2 id="home-features-title">{copy.home.featuresTitle}</h2>
        </div>
        <div className="feature-card-grid">
          {copy.home.featureCards.map((feature, index) => (
            <article className="feature-card" key={feature.id}>
              <span className="feature-index" aria-hidden="true">0{index + 1}</span>
              <p className="status-pill">{feature.status}</p>
              <h3>{feature.title}</h3>
              <p>{feature.body}</p>
            </article>
          ))}
        </div>
        <PageLink locale={locale} page="features" className="text-link">
          {copy.common.readMore} {copy.nav.features}
        </PageLink>
      </section>

      <ThemePreview copy={copy.home} />

      <section className="limits-section" aria-labelledby="download-limits-title">
        <div className="limits-copy">
          <p className="eyebrow">{copy.common.experimental}</p>
          <h2 id="download-limits-title">{copy.home.limitsTitle}</h2>
          <ul className="limit-list">
            {copy.home.limits.map((limit) => <li key={limit}>{limit}</li>)}
          </ul>
          <PageLink locale={locale} page="downloads" className="button button-secondary">
            {copy.home.primaryAction}
          </PageLink>
        </div>
        <div className="limits-visual" aria-hidden="true">
          <Image
            src="/screenshots/personalization-home.png"
            alt=""
            width={1440}
            height={900}
            sizes="(max-width: 760px) 92vw, 440px"
            className="limits-screenshot"
          />
        </div>
      </section>

      <section className="transparency-note" aria-labelledby="transparency-title">
        <h2 id="transparency-title">{copy.home.closeTitle}</h2>
        <p>{copy.home.closeBody}</p>
        <p className="capture-source-note">{copy.home.captureNote}</p>
        <a href={repositoryUrl} target="_blank" rel="noopener noreferrer">
          {copy.common.repository}
        </a>
      </section>
    </div>
  );
}
