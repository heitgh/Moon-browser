"use client";

import { useState, type FormEvent } from "react";
import { useSWRConfig } from "swr";
import { getCommunityCopy } from "@/lib/community-copy";
import type { Locale } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";

export interface PreferencesFormData {
  locale: Locale;
  appearance: "system" | "dark" | "light" | "contrast";
  text_scale_percent: number;
  reduce_motion: boolean;
}

export function PreferencesForm({ locale, userId, initial }: { locale: Locale; userId: string; initial: PreferencesFormData }) {
  const copy = getCommunityCopy(locale);
  const { mutate } = useSWRConfig();
  const [preferences, setPreferences] = useState(initial);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setIsSaving(true);
    try {
      const { error } = await createClient()
        .from("user_preferences")
        .update({ ...preferences, updated_at: new Date().toISOString() })
        .eq("user_id", userId);
      if (error) throw error;
      await mutate("moon-site-preferences");
      setMessage(copy.preferencesSaved);
      setIsError(false);
    } catch {
      setMessage(copy.preferencesError);
      setIsError(true);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="community-card" aria-labelledby="preferences-title">
      <h2 id="preferences-title">{copy.preferencesTitle}</h2>
      <p>{copy.preferencesIntro}</p>
      <form className="community-form" onSubmit={handleSubmit}>
        <div className="community-field">
          <label htmlFor="preference-locale">{copy.locale}</label>
          <select id="preference-locale" className="community-input" value={preferences.locale} onChange={(event) => setPreferences((current) => ({ ...current, locale: event.currentTarget.value as Locale }))}>
            <option value="pt-BR">{copy.localePortuguese}</option>
            <option value="en">{copy.localeEnglish}</option>
            <option value="es">{copy.localeSpanish}</option>
          </select>
        </div>
        <div className="community-field">
          <label htmlFor="preference-appearance">{copy.appearance}</label>
          <select id="preference-appearance" className="community-input" value={preferences.appearance} onChange={(event) => setPreferences((current) => ({ ...current, appearance: event.currentTarget.value as PreferencesFormData["appearance"] }))}>
            <option value="system">{copy.appearanceSystem}</option>
            <option value="dark">{copy.appearanceDark}</option>
            <option value="light">{copy.appearanceLight}</option>
            <option value="contrast">{copy.appearanceContrast}</option>
          </select>
        </div>
        <div className="community-field">
          <label htmlFor="preference-text-scale">{copy.textScale}</label>
          <input id="preference-text-scale" className="community-input" type="number" min={80} max={200} step={10} value={preferences.text_scale_percent} onChange={(event) => setPreferences((current) => ({ ...current, text_scale_percent: Number(event.currentTarget.value) }))} />
        </div>
        <label className="community-checkbox">
          <input type="checkbox" checked={preferences.reduce_motion} onChange={(event) => setPreferences((current) => ({ ...current, reduce_motion: event.currentTarget.checked }))} />
          <span>{copy.reduceMotion}</span>
        </label>
        {message ? <p className={`community-message ${isError ? "community-message-error" : ""}`} role={isError ? "alert" : "status"} aria-live="polite">{message}</p> : null}
        <button className="button button-secondary" type="submit" disabled={isSaving}>{isSaving ? copy.working : copy.savePreferences}</button>
      </form>
    </section>
  );
}
