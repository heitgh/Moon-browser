"use client";

import { useRef, useState, type FormEvent } from "react";
import { getCommunityCopy } from "@/lib/community-copy";
import type { Locale } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";

const MAX_THEME_BYTES = 8 * 1024 * 1024;

export function ThemeSubmissionForm({ locale }: { locale: Locale }) {
  const copy = getCommunityCopy(locale);
  const [file, setFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setIsError(false);

    if (!file || !file.name.toLowerCase().endsWith(".moontheme")) {
      setMessage(copy.uploadInvalid);
      setIsError(true);
      return;
    }
    if (file.size === 0 || file.size > MAX_THEME_BYTES) {
      setMessage(copy.uploadTooLarge);
      setIsError(true);
      return;
    }

    setIsUploading(true);
    try {
      const supabase = createClient();
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) throw new Error("auth");
      if (!user.email_confirmed_at) {
        setMessage(copy.emailUnconfirmed);
        setIsError(true);
        return;
      }

      const objectPath = `${user.id}/${crypto.randomUUID()}.moontheme`;
      const { error: uploadError } = await supabase.storage
        .from("theme-submissions")
        .upload(objectPath, file, {
          cacheControl: "0",
          contentType: "application/octet-stream",
          upsert: false,
        });
      if (uploadError) {
        setMessage(copy.uploadFailure);
        setIsError(true);
        return;
      }

      const response = await fetch("/api/themes/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ objectPath }),
      });
      const result = await response.json().catch(() => ({})) as { code?: string };
      if (!response.ok) {
        const errorCopy = result.code === "invalid_theme" ? copy.uploadInvalid
          : result.code === "archive_too_large" ? copy.uploadTooLarge
            : result.code === "incompatible" ? copy.uploadIncompatible
              : result.code === "duplicate_version" ? copy.uploadDuplicate
                : result.code === "upload_limit" ? copy.uploadLimit
                  : copy.uploadFailure;
        setMessage(errorCopy);
        setIsError(true);
        return;
      }

      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setMessage(copy.uploadSuccess);
      setIsError(false);
    } catch {
      setMessage(copy.uploadFailure);
      setIsError(true);
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <section className="community-card" aria-labelledby="theme-upload-title">
      <h2 id="theme-upload-title">{copy.submitTheme}</h2>
      <p>{copy.themeFileHelp}</p>
      <p className="community-hint">{copy.trustNotice}</p>
      <form className="community-form" onSubmit={handleSubmit}>
        <div className="community-field">
          <label htmlFor="theme-package">{copy.themeFile}</label>
          <input ref={fileInputRef} id="theme-package" className="community-input community-file-input" type="file" accept=".moontheme,application/zip" required onChange={(event) => setFile(event.currentTarget.files?.[0] ?? null)} />
        </div>
        {message ? <p className={`community-message ${isError ? "community-message-error" : ""}`} role={isError ? "alert" : "status"} aria-live="polite">{message}</p> : null}
        <button className="button button-primary" type="submit" disabled={isUploading || !file}>{isUploading ? copy.uploading : copy.uploadAction}</button>
      </form>
    </section>
  );
}
