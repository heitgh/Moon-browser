import Link from "next/link";
import type { ReactNode } from "react";
import { getPagePath, type Locale, type PageKey } from "@/lib/i18n";

interface PageLinkProps {
  locale: Locale;
  page: PageKey;
  children: ReactNode;
  className?: string;
  current?: boolean;
  ariaLabel?: string;
}

export function PageLink({
  locale,
  page,
  children,
  className,
  current = false,
  ariaLabel,
}: PageLinkProps) {
  return (
    <Link
      href={getPagePath(locale, page)}
      className={className}
      aria-current={current ? "page" : undefined}
      aria-label={ariaLabel}
      transitionTypes={["site-lateral"]}
    >
      {children}
    </Link>
  );
}
