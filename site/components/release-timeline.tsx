import type { Locale } from "@/lib/i18n";
import type { SiteCopy } from "@/lib/messages/types";
import type { ReleaseItem } from "@/lib/release-catalog";

function formatReleaseDate(value: string | null, locale: Locale) {
  if (!value) return null;
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(value));
}

export function ReleaseTimeline({
  releases,
  locale,
  copy,
}: {
  releases: ReleaseItem[];
  locale: Locale;
  copy: SiteCopy["releases"] & SiteCopy["downloads"];
}) {
  if (releases.length === 0) {
    return <p className="empty-state">{copy.emptyCatalog}</p>;
  }

  return (
    <ol className="release-timeline">
      {releases.map((release) => (
        <li className="release-timeline-item" key={release.tag}>
          <div className="release-timeline-marker" aria-hidden="true" />
          <article className="release-card">
            <div className="release-card-meta">
              <span className={`status-pill status-${release.channel}`}>
                {copy[release.channel]}
              </span>
              {formatReleaseDate(release.publishedAt, locale) ? (
                <time dateTime={release.publishedAt ?? undefined}>
                  {formatReleaseDate(release.publishedAt, locale)}
                </time>
              ) : null}
            </div>
            <h2>{release.title}</h2>
            <p className="release-card-version">{release.tag}</p>
            {release.assets.length === 0 ? <p>{copy.noAssets}</p> : null}
            <p className="release-card-platforms">
              {release.assets.length} {copy.fileCount} · {release.checksums.length} {copy.checksumFiles}
            </p>
            <a href={release.notesUrl} target="_blank" rel="noopener noreferrer">
              {copy.notesAction}
            </a>
          </article>
        </li>
      ))}
    </ol>
  );
}
