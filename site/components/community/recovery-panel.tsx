"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { getCommunityCopy } from "@/lib/community-copy";
import type { Locale } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";
import { getAuthRedirectUrl } from "@/lib/supabase/auth-redirect";

export function RecoveryPanel({ locale, mode }: { locale: Locale; mode: "request" | "update" }) {
  const copy = getCommunityCopy(locale);
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setIsSubmitting(true);

    if (mode === "update" && password !== repeatPassword) {
      setMessage(copy.passwordMismatch);
      setIsError(true);
      setIsSubmitting(false);
      return;
    }

    try {
      const supabase = createClient();
      if (mode === "request") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: getAuthRedirectUrl(`/${locale}/account/recover?mode=update`),
        });
        if (error) throw error;
        setMessage(copy.resetSent);
      } else {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        setMessage(copy.passwordUpdated);
        window.setTimeout(() => {
          router.replace(`/${locale}/account`);
          router.refresh();
        }, 900);
      }
      setIsError(false);
    } catch {
      setMessage(copy.recoveryError);
      setIsError(true);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="community-card auth-card" aria-labelledby="recovery-heading">
      <h2 id="recovery-heading">{mode === "request" ? copy.resetTitle : copy.newPassword}</h2>
      <p>{mode === "request" ? copy.resetLead : copy.passwordUpdateLead}</p>
      <form className="community-form" onSubmit={handleSubmit}>
        {mode === "request" ? (
          <div className="community-field">
            <label htmlFor="recovery-email">{copy.email}</label>
            <input id="recovery-email" className="community-input" type="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.currentTarget.value)} />
          </div>
        ) : (
          <>
            <div className="community-field">
              <label htmlFor="recovery-password">{copy.newPassword}</label>
              <input id="recovery-password" className="community-input" type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={password} onChange={(event) => setPassword(event.currentTarget.value)} />
            </div>
            <div className="community-field">
              <label htmlFor="recovery-password-repeat">{copy.repeatPassword}</label>
              <input id="recovery-password-repeat" className="community-input" type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={repeatPassword} onChange={(event) => setRepeatPassword(event.currentTarget.value)} />
            </div>
          </>
        )}
        {message ? <p className={`community-message ${isError ? "community-message-error" : ""}`} role={isError ? "alert" : "status"} aria-live="polite">{message}</p> : null}
        <button className="button button-primary" type="submit" disabled={isSubmitting}>
          {isSubmitting ? copy.working : mode === "request" ? copy.sendReset : copy.updatePassword}
        </button>
      </form>
      <Link className="community-text-link" href={`/${locale}/account`}>{copy.backToAccount}</Link>
    </section>
  );
}
