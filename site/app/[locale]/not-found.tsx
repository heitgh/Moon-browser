import { getMessages } from "@/lib/messages";
import { DEFAULT_LOCALE } from "@/lib/i18n";
import { PageLink } from "@/components/page-link";

export default function NotFound() {
  const copy = getMessages(DEFAULT_LOCALE);

  return (
    <main className="page-content not-found-page" id="main-content" tabIndex={-1}>
      <div className="not-found-card">
        <p className="eyebrow">404</p>
        <h1>{copy.common.notFoundTitle}</h1>
        <p>{copy.common.notFoundBody}</p>
        <PageLink locale={DEFAULT_LOCALE} page="home" className="button button-primary">
          {copy.common.notFoundAction}
        </PageLink>
      </div>
    </main>
  );
}
