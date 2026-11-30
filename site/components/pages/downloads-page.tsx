import { Suspense } from "react";
import type { Locale } from "@/lib/i18n";
import type { SiteCopy } from "@/lib/messages/types";
import type { ReleaseCatalog } from "@/lib/release-catalog";
import { PageHeading } from "@/components/page-heading";
import { ReleaseExplorer } from "@/components/release-explorer";

export function DownloadsPage({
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
        eyebrow={copy.common.official}
        title={copy.downloads.title}
        lead={copy.downloads.intro}
      />
      <Suspense
        fallback={
          <p className="catalog-source" role="status">
            {copy.downloads.loadingSelection}
          </p>
        }
      >
        <ReleaseExplorer catalog={catalog} locale={locale} copy={copy.downloads} />
      </Suspense>
    </div>
  );
}
