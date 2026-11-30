"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useSWRConfig } from "swr";
import { getCommunityCopy } from "@/lib/community-copy";
import type { Locale } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";
import { getAuthRedirectUrl } from "@/lib/supabase/auth-redirect";

interface AuthPanelProps {
  locale: Locale;
  initialMode?: "signIn" | "signUp";
  callbackError?: boolean;
}

function authMessage(error: unknown, mode: "signIn" | "signUp", copy: ReturnType<typeof getCommunityCopy>) {
  const authError = (error ?? {}) as { code?: string; status?: number };
  if (authError.code === "weak_password") return copy.weakPassword;
  if (authError.code === "email_address_invalid") return copy.invalidEmail;
  if (authError.code === "email_address_not_authorized") return copy.emailNotAuthorized;
  if (authError.code === "email_address_not_authorized") return copy.emailNotAuthorized;
  if (["over_email_send_rate_limit", "over_request_rate_limit"].includes(authError.code ?? "") || authError.status === 429) {
    return copy.rateLimited;
  }
  if (authError.code === "email_not_confirmed") return copy.emailNotConfirmed;
  return mode === "signIn" ? copy.signInError : copy.signUpError;
}

export function AuthPanel({ locale, initialMode = "signIn", callbackError = false }: AuthPanelProps) {
  const copy = getCommunityCopy(locale);
  const router = useRouter();
  const { mutate } = useSWRConfig();
  const [mode, setMode] = useState(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [message, setMessage] = useState(callbackError ? copy.authCallbackError : "");
  const [messageKind, setMessageKind] = useState<"status" | "error">(callbackError ? "error" : "status");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setIsSubmitting(true);

    if (mode === "signUp" && password !== repeatPassword) {
      setMessage(copy.passwordMismatch);
      setMessageKind("error");
      setIsSubmitting(false);
      return;
    }

    try {
      const supabase = createClient();
      if (mode === "signIn") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        await mutate("moon-site-preferences");
        router.replace(`/${locale}/account`);
        router.refresh();
        return;
      }

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: getAuthRedirectUrl(`/${locale}/account`),
        },
      });
      if (error) throw error;

      if (data.session) {
        await mutate("moon-site-preferences");
        router.replace(`/${locale}/account`);
        router.refresh();
        return;
      }

      setMessage(copy.accountCreated);
      setMessageKind("status");
      setPassword("");
      setRepeatPassword("");
    } catch (error) {
      setMessage(authMessage(error, mode, copy));
      setMessageKind("error");
    } finally {
      setIsSubmitting(false);
    }
  }

  function changeMode(nextMode: "signIn" | "signUp") {
    setMode(nextMode);
    setMessage("");
  }

  return (
    <section className="community-card auth-card" aria-labelledby="auth-heading">
      <div className="community-tabs" role="group" aria-label={copy.accountTitle}>
        <button type="button" aria-pressed={mode === "signIn"} onClick={() => changeMode("signIn")}>
          {copy.signIn}
        </button>
        <button type="button" aria-pressed={mode === "signUp"} onClick={() => changeMode("signUp")}>
          {copy.signUp}
        </button>
      </div>

      <h2 id="auth-heading">{mode === "signIn" ? copy.signIn : copy.signUp}</h2>
      <aside className="notice notice-caution community-notice">{copy.authPreviewWarning}</aside>

      <form className="community-form" onSubmit={handleSubmit}>
        <div className="community-field">
          <label htmlFor="community-email">{copy.email}</label>
          <input
            id="community-email"
            className="community-input"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.currentTarget.value)}
          />
        </div>
        <div className="community-field">
          <label htmlFor="community-password">{copy.password}</label>
          <input
            id="community-password"
            className="community-input"
            type="password"
            autoComplete={mode === "signIn" ? "current-password" : "new-password"}
            required
            minLength={mode === "signUp" ? 12 : undefined}
            maxLength={128}
            value={password}
            onChange={(event) => setPassword(event.currentTarget.value)}
          />
        </div>
        {mode === "signUp" ? (
          <div className="community-field">
            <label htmlFor="community-password-repeat">{copy.repeatPassword}</label>
            <input
              id="community-password-repeat"
              className="community-input"
              type="password"
              autoComplete="new-password"
              required
              minLength={12}
              maxLength={128}
              value={repeatPassword}
              onChange={(event) => setRepeatPassword(event.currentTarget.value)}
            />
          </div>
        ) : null}
        {message ? (
          <p className={`community-message ${messageKind === "error" ? "community-message-error" : ""}`} role={messageKind === "error" ? "alert" : "status"} aria-live="polite">
            {message}
          </p>
        ) : null}
        <button className="button button-primary" type="submit" disabled={isSubmitting}>
          {isSubmitting ? copy.working : mode === "signIn" ? copy.signInAction : copy.signUpAction}
        </button>
      </form>

      {mode === "signIn" ? (
        <Link className="community-text-link" href={`/${locale}/account/recover`}>
          {copy.forgotPassword}
        </Link>
      ) : null}
    </section>
  );
}
