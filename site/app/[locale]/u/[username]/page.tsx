import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeading } from "@/components/page-heading";
import { PageTransition } from "@/components/page-transition";
import { getCommunityCopy } from "@/lib/community-copy";
import { isLocale, type Locale } from "@/lib/i18n";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ locale: string; username: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : "pt-BR";
  const copy = getCommunityCopy(locale);
  return { title: `${copy.publicProfileTitle} · Moon Browser`, robots: { index: false, follow: false } };
}

function safePublicLink(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

export default async function PublicProfilePage({ params }: PageProps) {
  const { locale: rawLocale, username } = await params;
  if (!isLocale(rawLocale)) notFound();
  const locale = rawLocale;
  const copy = getCommunityCopy(locale);
  if (!isSupabaseConfigured()) notFound();
  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("user_id, username, display_name, bio, links")
    .eq("username", username.toLowerCase())
    .eq("is_public", true)
    .maybeSingle();

  if (!profile) notFound();

  const { data: themes } = await supabase
    .from("themes")
    .select("id, title, slug, description, published_at")
    .eq("owner_id", profile.user_id)
    .eq("status", "published")
    .order("published_at", { ascending: false })
    .limit(50);

  const links = Array.isArray(profile.links) ? profile.links.filter(safePublicLink) : [];
  const publicThemes = themes ?? [];

  return (
    <PageTransition pageId={`community-profile:${locale}:${profile.username}`}>
      <div className="page-stack community-page">
        <PageHeading eyebrow={copy.publicProfileTitle} title={profile.display_name || `@${profile.username}`} lead={`@${profile.username}`} />
        {profile.bio || links.length ? (
          <section className="community-card">
            {profile.bio ? <p className="public-profile-bio">{profile.bio}</p> : null}
            {links.length ? <ul className="public-profile-links">{links.map((link) => <li key={link}><a href={link} target="_blank" rel="noopener noreferrer">{new URL(link).hostname}</a></li>)}</ul> : null}
          </section>
        ) : null}
        <section className="community-card" aria-labelledby="public-themes-title">
          <h2 id="public-themes-title">{copy.publicThemes}</h2>
          {publicThemes.length === 0 ? <p className="community-empty">{copy.noPublicThemes}</p> : (
            <ul className="theme-submission-list">
              {publicThemes.map((theme) => <li key={theme.id}><div><strong>{theme.title}</strong>{theme.description ? <span className="community-hint">{theme.description}</span> : null}</div><span className="theme-status" data-state="published">{copy.themeStatus.published}</span></li>)}
            </ul>
          )}
        </section>
      </div>
    </PageTransition>
  );
}
