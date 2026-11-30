"use client";

import {
  createContext,
  use,
  useEffect,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import useSWR from "swr";
import { createClient } from "@/lib/supabase/client";
import type { Locale } from "@/lib/i18n";
import type { SiteCopy } from "@/lib/messages/types";

type Appearance = "system" | "dark" | "light" | "contrast";
type MotionPreference = "system" | "reduce";

interface SavedPreferences {
  userId: string;
  appearance: Appearance;
  textScale: number;
  motion: MotionPreference;
}

type PreferencePatch = Partial<Pick<SavedPreferences, "appearance" | "textScale" | "motion">>;
type LocalPreferences = Pick<SavedPreferences, "appearance" | "textScale" | "motion">;

interface PreferencesValue extends LocalPreferences {
  setAppearance: (value: Appearance) => void;
  decreaseText: () => void;
  increaseText: () => void;
  toggleMotion: () => void;
  reset: () => void;
}

const DEFAULT_PREFERENCES: LocalPreferences = {
  appearance: "system",
  textScale: 1,
  motion: "system",
};
const PreferencesContext = createContext<PreferencesValue | null>(null);

async function loadSavedPreferences(): Promise<SavedPreferences | null> {
  try {
    const supabase = createClient();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return null;
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) return null;
    const { data, error } = await supabase
      .from("user_preferences")
      .select("appearance, text_scale_percent, reduce_motion")
      .eq("user_id", user.id)
      .maybeSingle();
    if (error || !data) return null;
    return {
      userId: user.id,
      appearance: data.appearance as Appearance,
      textScale: data.text_scale_percent / 100,
      motion: data.reduce_motion ? "reduce" : "system",
    };
  } catch {
    return null;
  }
}

export function SitePreferencesProvider({ children }: { children: ReactNode }) {
  const [localPreferences, setLocalPreferences] = useState<LocalPreferences>(DEFAULT_PREFERENCES);
  const { data: saved, mutate } = useSWR<SavedPreferences | null>("moon-site-preferences", loadSavedPreferences, {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  });
  const preferences = saved ?? localPreferences;
  const { appearance, textScale, motion } = preferences;

  useEffect(() => {
    document.documentElement.style.fontSize = textScale === 1 ? "" : `${textScale * 100}%`;
  }, [textScale]);

  async function persist(patch: PreferencePatch) {
    if (saved === null) return;
    try {
      const supabase = createClient();
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) return;
      const databasePatch = {
        ...(patch.appearance ? { appearance: patch.appearance } : {}),
        ...(patch.textScale !== undefined ? { text_scale_percent: Math.round(patch.textScale * 100) } : {}),
        ...(patch.motion ? { reduce_motion: patch.motion === "reduce" } : {}),
        updated_at: new Date().toISOString(),
      };
      const { error } = await supabase.from("user_preferences").update(databasePatch).eq("user_id", user.id);
      if (error && saved?.userId === user.id) await mutate();
    } catch {
      return;
    }
  }

  function updatePreferences(patch: PreferencePatch) {
    if (saved) {
      void mutate({ ...saved, ...patch }, { revalidate: false });
    } else {
      setLocalPreferences((current) => ({ ...current, ...patch }));
    }
    void persist(patch);
  }

  function changeTextScale(direction: -1 | 1) {
    const next = Math.min(2, Math.max(1, textScale + direction * 0.25));
    updatePreferences({ textScale: next });
  }

  function toggleMotion() {
    updatePreferences({ motion: motion === "reduce" ? "system" : "reduce" });
  }

  function reset() {
    updatePreferences({ appearance: "system", textScale: 1, motion: "system" });
  }

  const value: PreferencesValue = {
    appearance,
    textScale,
    motion,
    setAppearance: (next) => updatePreferences({ appearance: next }),
    decreaseText: () => changeTextScale(-1),
    increaseText: () => changeTextScale(1),
    toggleMotion,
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
