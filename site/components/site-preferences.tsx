"use client";

import {
  createContext,
  use,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import type { Locale } from "@/lib/i18n";
import type { SiteCopy } from "@/lib/messages/types";

type Appearance = "system" | "dark" | "light" | "contrast";
type MotionPreference = "system" | "reduce";

interface PreferencesValue {
  appearance: Appearance;
  textScale: number;
  motion: MotionPreference;
  setAppearance: (value: Appearance) => void;
  decreaseText: () => void;
  increaseText: () => void;
  toggleMotion: () => void;
  reset: () => void;
}

const PreferencesContext = createContext<PreferencesValue | null>(null);

export function SitePreferencesProvider({ children }: { children: ReactNode }) {
  const [appearance, setAppearance] = useState<Appearance>("system");
  const [textScale, setTextScale] = useState(1);
  const [motion, setMotion] = useState<MotionPreference>("system");

  function changeTextScale(direction: -1 | 1) {
    const next = Math.min(2, Math.max(1, textScale + direction * 0.25));
    setTextScale(next);
    document.documentElement.style.fontSize = next === 1 ? "" : `${next * 100}%`;
  }

  function reset() {
    setAppearance("system");
    setTextScale(1);
    setMotion("system");
    document.documentElement.style.fontSize = "";
  }

  const value: PreferencesValue = {
    appearance,
    textScale,
    motion,
    setAppearance,
    decreaseText: () => changeTextScale(-1),
    increaseText: () => changeTextScale(1),
    toggleMotion: () =>
      setMotion((current) => (current === "reduce" ? "system" : "reduce")),
    reset,
  };

  return (
    <PreferencesContext.Provider value={value}>
      <div
        className="site-shell"
        data-theme={appearance}
        data-motion={motion}
        data-text-scale={textScale}
      >
        {children}
      </div>
    </PreferencesContext.Provider>
  );
}

function usePreferences() {
  const value = use(PreferencesContext);
  if (!value) throw new Error("SitePreferencesProvider está ausente.");
  return value;
}

export function AccessibilityTools({
  copy,
  locale,
}: {
  copy: SiteCopy["accessibility"];
  locale: Locale;
}) {
  const preferences = usePreferences();
  const scaleLabel = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 0,
    style: "percent",
  }).format(preferences.textScale);
  const style = {
    viewTransitionName: "accessibility-tools",
  } as CSSProperties;

  return (
    <details className="accessibility-tools" style={style}>
      <summary aria-label={copy.label}>
        <span className="accessibility-mark" aria-hidden="true">
          Aa
        </span>
        <span className="accessibility-label">{copy.label}</span>
      </summary>
      <div className="accessibility-panel">
        <label className="control-label" htmlFor="site-appearance">
          {copy.appearance}
        </label>
        <select
          id="site-appearance"
          value={preferences.appearance}
          onChange={(event) =>
            preferences.setAppearance(event.currentTarget.value as Appearance)
          }
        >
          <option value="system">{copy.modes.system}</option>
          <option value="dark">{copy.modes.dark}</option>
          <option value="light">{copy.modes.light}</option>
          <option value="contrast">{copy.modes.contrast}</option>
        </select>

        <div className="text-size-control">
          <span className="control-label">{copy.textSize}</span>
          <div className="text-size-row">
            <button
              type="button"
              aria-label={copy.decreaseText}
              onClick={preferences.decreaseText}
              disabled={preferences.textScale <= 1}
            >
              A−
            </button>
            <output aria-live="polite">
              {copy.currentSize}: {scaleLabel}
            </output>
            <button
              type="button"
              aria-label={copy.increaseText}
              onClick={preferences.increaseText}
              disabled={preferences.textScale >= 2}
            >
              A+
            </button>
          </div>
        </div>

        <button
          type="button"
          className="motion-toggle"
          aria-pressed={preferences.motion === "reduce"}
          onClick={preferences.toggleMotion}
        >
          {preferences.motion === "reduce" ? copy.motionReduced : copy.reduceMotion}
        </button>
        <button type="button" className="reset-preferences" onClick={preferences.reset}>
          {copy.reset}
        </button>
      </div>
    </details>
  );
}
