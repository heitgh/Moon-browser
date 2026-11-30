import { ViewTransition, type ReactNode } from "react";

export function PageTransition({
  pageId,
  children,
}: {
  pageId: string;
  children: ReactNode;
}) {
  return (
    <ViewTransition
      key={pageId}
      name="site-page-content"
      share={{ "site-lateral": "route-fade", default: "none" }}
      default="none"
    >
      <main id="main-content" className="page-content" tabIndex={-1}>
        {children}
      </main>
    </ViewTransition>
  );
}
