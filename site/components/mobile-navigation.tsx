"use client";

import { useRef, type MouseEvent, type ReactNode } from "react";

interface MobileNavigationProps {
  label: string;
  children: ReactNode;
}

export function MobileNavigation({ label, children }: MobileNavigationProps) {
  const detailsRef = useRef<HTMLDetailsElement>(null);

  function closeAfterNavigation(event: MouseEvent<HTMLDetailsElement>) {
    if ((event.target as HTMLElement).closest("a")) {
      detailsRef.current?.removeAttribute("open");
    }
  }

  return (
    <details
      className="mobile-navigation"
      ref={detailsRef}
      onClick={closeAfterNavigation}
    >
      <summary>
        <span className="sr-only">{label}</span>
        <span className="menu-lines" aria-hidden="true" />
      </summary>
      <nav className="mobile-navigation-panel" aria-label={label}>
        {children}
      </nav>
    </details>
  );
}
