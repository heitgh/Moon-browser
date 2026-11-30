import type { PageKey, Locale } from "@/lib/i18n";
import type { SiteCopy } from "@/lib/messages/types";
import { PageHeading } from "@/components/page-heading";

const legalPages = new Set<PageKey>(["privacy", "terms", "cookies", "licenses", "brand"]);

export function isLegalPage(page: PageKey): page is "privacy" | "terms" | "cookies" | "licenses" | "brand" {
  return legalPages.has(page);
}

export function LegalPage({
  locale,
  page,
  copy,
}: {
  locale: Locale;
  page: "privacy" | "terms" | "cookies" | "licenses" | "brand";
  copy: SiteCopy;
}) {
  const legal = copy.legal[page];

  return (
    <div className="page-stack">
      <PageHeading eyebrow={copy.footer.legal} title={legal.title} lead={legal.intro} />
      <aside className="notice notice-caution">{legal.reviewNote}</aside>
      <div className="legal-sections">
        {legal.sections.map((section, index) => (
          <section className="prose-card" key={section.title}>
            <p className="eyebrow">{String(index + 1).padStart(2, "0")}</p>
            <h2>{section.title}</h2>
            <p>{section.body}</p>
          </section>
        ))}
      </div>
      <p className="small-note" lang={locale}>{copy.footer.license}</p>
    </div>
  );
}
