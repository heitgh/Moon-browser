"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { getCommunityCopy } from "@/lib/community-copy";
import type { Locale } from "@/lib/i18n";

export interface ProfileFormData {
  username: string;
  display_name: string;
  bio: string;
  links: string[];
  is_public: boolean;
}

export function ProfileForm({ locale, profile }: { locale: Locale; profile: ProfileFormData }) {
  const copy = getCommunityCopy(locale);
  const [username, setUsername] = useState(profile.username);
  const [displayName, setDisplayName] = useState(profile.display_name);
  const [bio, setBio] = useState(profile.bio);
  const [links, setLinks] = useState(profile.links.join("\n"));
  const [isPublic, setIsPublic] = useState(profile.is_public);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setIsSaving(true);

    try {
      const response = await fetch("/api/community/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          displayName,
          bio,
          links: links.split(/\r?\n/).map((value) => value.trim()).filter(Boolean),
          isPublic,
        }),
      });
      const result = await response.json().catch(() => ({})) as { code?: string };
      if (!response.ok) {
        setMessage(result.code === "username_taken" ? copy.usernameTaken : result.code === "invalid_profile" ? copy.profileInvalid : copy.profileError);
        setIsError(true);
        return;
      }
      setMessage(copy.profileSaved);
      setIsError(false);
    } catch {
      setMessage(copy.profileError);
      setIsError(true);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="community-card" aria-labelledby="profile-form-title">
      <h2 id="profile-form-title">{copy.profileTitle}</h2>
      <p>{copy.profileIntro}</p>
      <form className="community-form" onSubmit={handleSubmit}>
        <div className="community-field">
          <label htmlFor="profile-username">{copy.username}</label>
          <input id="profile-username" className="community-input" required minLength={3} maxLength={24} pattern="[a-z0-9][a-z0-9_-]{2,23}" autoComplete="username" value={username} onChange={(event) => setUsername(event.currentTarget.value.toLowerCase())} />
        </div>
        <div className="community-field">
          <label htmlFor="profile-display-name">{copy.displayName}</label>
          <input id="profile-display-name" className="community-input" maxLength={80} value={displayName} onChange={(event) => setDisplayName(event.currentTarget.value)} />
        </div>
        <div className="community-field">
          <label htmlFor="profile-bio">{copy.bio}</label>
          <textarea id="profile-bio" className="community-input community-textarea" maxLength={280} rows={4} value={bio} onChange={(event) => setBio(event.currentTarget.value)} />
        </div>
        <div className="community-field">
          <label htmlFor="profile-links">{copy.links}</label>
          <textarea id="profile-links" className="community-input community-textarea" aria-describedby="profile-links-hint" rows={4} value={links} onChange={(event) => setLinks(event.currentTarget.value)} />
          <span className="community-hint" id="profile-links-hint">{copy.linksHint}</span>
        </div>
        <label className="community-checkbox">
          <input type="checkbox" checked={isPublic} onChange={(event) => setIsPublic(event.currentTarget.checked)} />
          <span>{copy.profilePublic}</span>
        </label>
        {message ? <p className={`community-message ${isError ? "community-message-error" : ""}`} role={isError ? "alert" : "status"} aria-live="polite">{message}</p> : null}
        <button className="button button-primary" type="submit" disabled={isSaving}>{isSaving ? copy.working : copy.saveProfile}</button>
      </form>
      {isPublic ? <Link className="community-text-link" href={`/${locale}/u/${encodeURIComponent(username)}`}>{copy.publicProfileLink}</Link> : <p className="community-hint">{copy.profilePrivate}</p>}
    </section>
  );
}
