"use client";

import { useSearchParams } from "next/navigation";
import type { ReleaseCatalog, ReleaseItem, ReleasePlatform } from "@/lib/release-catalog";
import type { Locale } from "@/lib/i18n";
import type { SiteCopy } from "@/lib/messages/types";

const platformOrder: ReleasePlatform[] = ["windows", "linux", "macos", "mobile"];
const officialReleasesUrl = "https://github.com/heitgh/Moon-browser/releases";

function channelLabel(channel: ReleaseItem["channel"], copy: SiteCopy["downloads"]) {
  return copy[channel];
}

function formattedDate(value: string | null, locale: Locale) {
  if (!value) return "";
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(value));
}

function formattedSize(bytes: number, locale: Locale) {
  const mebibytes = bytes / 1024 ** 2;
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(mebibytes)} MiB`;
}

export function ReleaseExplorer({
  catalog,
  locale,
  copy,
}: {
  catalog: ReleaseCatalog;
  locale: Locale;
  copy: SiteCopy["downloads"];
}) {
  const choices = catalog.releases.filter((release) => release.assets.length > 0);
  const searchParams = useSearchParams();
  const selectedTag = searchParams.get("release");
  const selectedRelease = choices.find((release) => release.tag === selectedTag) ?? choices[0];

  function selectRelease(tag: string) {
    if (!choices.some((release) => release.tag === tag)) return;
    const url = new URL(window.location.href);
    url.searchParams.set("release", tag);
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }
  const sourceMessage =
    catalog.source === "github-api"
      ? copy.sourceApi
      : `${copy.sourceSnapshot} ${new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(new Date(catalog.lastVerifiedAt))}.`;

  return (
    <section className="release-explorer" aria-labelledby="release-explorer-title">
      <h2 className="sr-only" id="release-explorer-title">{copy.title}</h2>
      <div className="catalog-source" role="status">
        <span className="source-indicator" aria-hidden="true" />
        <span>{sourceMessage}</span>
        {catalog.source === "github-api" ? <span>{copy.apiRefresh}</span> : null}
      </div>

      {choices.length === 0 ? (
        <p className="empty-state">{copy.emptyCatalog}</p>
      ) : (
        <>
          <label className="control-label" htmlFor="release-select">
            {copy.chooseRelease}
          </label>
          <select
            id="release-select"
            className="release-select"
            value={selectedRelease?.tag ?? ""}
            onChange={(event) => selectRelease(event.currentTarget.value)}
          >
            {choices.map((release) => (
              <option key={release.tag} value={release.tag}>
                {channelLabel(release.channel, copy)} — {release.tag}
              </option>
            ))}
          </select>
          <p className="catalog-source-note">{copy.selectionUrlNote}</p>

          {selectedRelease ? (
            <ReleaseDetails
              release={selectedRelease}
              copy={copy}
              locale={locale}
            />
          ) : null}
        </>
      )}

      <PageNotesLink label={copy.olderReleases} />
    </section>
  );
}

function ReleaseDetails({
  release,
  copy,
  locale,
}: {
  release: ReleaseItem;
  copy: SiteCopy["downloads"];
  locale: Locale;
}) {
  return (
    <div className="release-details">
      <header className="release-details-header">
        <div>
          <p className="eyebrow">{channelLabel(release.channel, copy)}</p>
          <h2>{release.title}</h2>
          {release.publishedAt ? (
            <p>{copy.releaseNotes}: {formattedDate(release.publishedAt, locale)}</p>
          ) : null}
        </div>
        <a href={release.notesUrl} target="_blank" rel="noopener noreferrer">
          {copy.releaseNotes}
        </a>
      </header>

      {release.channel !== "stable" ? (
        <p className="notice notice-warning">{copy.alphaNotice}</p>
      ) : null}
      {release.tag === "v0.6.0-alpha.7" ? (
        <p className="notice notice-caution">{copy.signatureNotice}</p>
      ) : null}

      <div className="platform-grid">
        {platformOrder.map((platform) => {
          const assets = release.assets.filter((asset) => asset.platform === platform);
          return (
            <section className="platform-card" key={platform} aria-labelledby={`platform-${platform}`}>
              <h3 id={`platform-${platform}`}>{copy.platforms[platform]}</h3>
              {assets.length > 0 ? (
                <ul className="asset-list">
                  {assets.map((asset) => (
                    <li key={asset.url} className="asset-item">
                      <code className="asset-name">{asset.name}</code>
                      <dl className="asset-metadata">
                        <div>
                          <dt>{copy.architecture}</dt>
                          <dd>{asset.architecture === "unspecified" ? copy.unknownArchitecture : asset.architecture}</dd>
                        </div>
                        <div><dt>{copy.fileFormat}</dt><dd>{asset.format}</dd></div>
                        <div><dt>{copy.fileSize}</dt><dd>{formattedSize(asset.size, locale)}</dd></div>
                      </dl>
                      <a
                        className="button button-primary asset-download"
                        href={asset.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`${copy.downloadFile}: ${asset.name}`}
                      >
                        {copy.downloadFile}
                      </a>
                      {asset.digest ? (
                        <details className="digest-details">
                          <summary>{copy.sha256}</summary>
                          <code className="digest-value">{asset.digest}</code>
                          <p>{copy.digestDisclaimer}</p>
                        </details>
                      ) : (
                        <p className="digest-unavailable">{copy.digestUnavailable}</p>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="platform-unavailable">{copy.noBuild}</p>
              )}
            </section>
          );
        })}
      </div>

      {release.checksums.length > 0 ? (
        <section className="checksum-section" aria-labelledby="checksum-title">
          <h3 id="checksum-title">{copy.checksumFiles}</h3>
          <ul className="checksum-list">
            {release.checksums.map((checksum) => (
              <li key={checksum.url}>
                <a href={checksum.url} target="_blank" rel="noopener noreferrer">
                  {checksum.name}
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function PageNotesLink({ label }: { label: string }) {
  return (
    <a className="text-link releases-link" href={officialReleasesUrl} target="_blank" rel="noopener noreferrer">
      {label}
    </a>
  );
}
