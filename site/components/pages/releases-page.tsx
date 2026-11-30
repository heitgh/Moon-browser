import type { Locale } from "@/lib/i18n";
import type { SiteCopy } from "@/lib/messages/types";
import type { ReleaseCatalog } from "@/lib/release-catalog";
import { PageHeading } from "@/components/page-heading";
import { ReleaseTimeline } from "@/components/release-timeline";

export function ReleasesPage({
  locale,
  copy,
  catalog,
}: {
  locale: Locale;
  copy: SiteCopy;
  catalog: ReleaseCatalog;
}) {
  return (
    <div className="page-stack">
      <PageHeading
        eyebrow={copy.nav.releases}
        title={copy.releases.title}
        lead={copy.releases.intro}
      />
      <p className="catalog-source-note">{copy.releases.sourceNote}</p>
      <ReleaseTimeline
        releases={catalog.releases.slice(0, 12)}
        locale={locale}
        copy={{ ...copy.releases, ...copy.downloads }}
      />
    </div>
  );
}
