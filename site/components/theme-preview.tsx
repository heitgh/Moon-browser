"use client";

import { useState, type CSSProperties } from "react";
import { demoThemes } from "@/lib/demo-themes";
import type { SiteCopy } from "@/lib/messages/types";

export function ThemePreview({ copy }: { copy: SiteCopy["home"] }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const selectedTheme = demoThemes[activeIndex];
  const selectedName = copy.demoPaletteNames[selectedTheme.id];
  const colors = selectedTheme.tokens.colors;
  const previewStyle = {
    "--preview-accent": colors?.accent,
    "--preview-background": colors?.background,
    "--preview-surface": colors?.surface,
    "--preview-elevated": colors?.surfaceElevated,
    "--preview-text": colors?.text,
    "--preview-muted": colors?.textMuted,
    "--preview-border": colors?.border,
    "--preview-wallpaper": `url(${selectedTheme.wallpaperUrl})`,
  } as CSSProperties;

  return (
    <section className="theme-demo-section" aria-labelledby="theme-demo-title">
      <div className="section-heading">
        <p className="eyebrow">{copy.demoEyebrow}</p>
        <h2 id="theme-demo-title">{copy.demoTitle}</h2>
        <p>{copy.demoBody}</p>
      </div>

      <div className="theme-demo-layout">
        <div className="theme-demo-controls" role="group" aria-label={copy.demoTitle}>
          {demoThemes.map((theme, index) => (
            <button
              key={theme.id}
              className="theme-swatch-button"
              type="button"
              aria-pressed={activeIndex === index}
              aria-controls="moon-theme-preview"
              onClick={() => setActiveIndex(index)}
            >
              <span
                className="theme-swatch"
                style={{ backgroundColor: theme.tokens.colors?.accent }}
                aria-hidden="true"
              />
              <span>{copy.demoPaletteNames[theme.id]}</span>
            </button>
          ))}
          <button
            type="button"
            className="theme-reset-button"
            aria-label={copy.demoReset}
            onClick={() => setActiveIndex(0)}
          >
            {copy.demoReset}
          </button>
        </div>

        <div className="theme-demo-preview-wrap">
          <div
            className="demo-browser-window"
            id="moon-theme-preview"
            role="img"
            aria-label={`${copy.demoAccessibleName}: ${selectedName}`}
            style={previewStyle}
          >
            <div className="demo-tabs" aria-hidden="true">
              <span className="demo-tab-active" translate="no">Moon Browser</span>
              <span className="demo-tab">{copy.demoWindow.newTab}</span>
              <span className="demo-tab-add">+</span>
            </div>
            <div className="demo-toolbar" aria-hidden="true">
              <span className="demo-address">{copy.demoWindow.addressPlaceholder}</span>
              <span className="demo-address-action">{copy.demoWindow.go}</span>
            </div>
            <div className="demo-workspaces" aria-hidden="true">
              <span>{copy.demoWindow.workspaceGroup}</span>
              <span className="demo-workspace-active">{copy.demoWindow.researchWorkspace}</span>
              <span>{copy.demoWindow.studyWorkspace}</span>
              <span>{copy.demoWindow.projectsWorkspace}</span>
              <span>+</span>
            </div>
            <div className="demo-home-content" aria-hidden="true">
              <span className="demo-home-clock">09:41</span>
              <span className="demo-home-brand">Moon</span>
              <span className="demo-home-greeting">{copy.demoWindow.greeting}</span>
              <span className="demo-search">{copy.demoWindow.addressPlaceholder}</span>
              <div className="demo-shortcuts">
                {copy.demoWindow.shortcuts.map((shortcut) => <span key={shortcut}>{shortcut}</span>)}
              </div>
            </div>
          </div>
          <p className="demo-preview-caption" aria-live="polite">
            {copy.demoSelected}: <strong>{selectedName}</strong>. {copy.demoPreviewOnly}
          </p>
        </div>
      </div>
    </section>
  );
}
