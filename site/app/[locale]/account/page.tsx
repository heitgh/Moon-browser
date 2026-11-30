import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeading } from "@/components/page-heading";
import { PageTransition } from "@/components/page-transition";
import { AuthPanel } from "@/components/community/auth-panel";
import { PreferencesForm, type PreferencesFormData } from "@/components/community/preferences-form";
import { ProfileForm, type ProfileFormData } from "@/components/community/profile-form";
import { SignOutButton } from "@/components/community/sign-out-button";
import { getCommunityCopy } from "@/lib/community-copy";
import { isLocale, type Locale } from "@/lib/i18n";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ auth?: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : "pt-BR";
  const copy = getCommunityCopy(locale);
  return { title: `${copy.accountTitle} · Moon Browser`, description: copy.accountLead, robots: { index: false, follow: false } };
}

export default async function AccountPage({ params, searchParams }: PageProps) {
  const [{ locale: rawLocale }, query] = await Promise.all([params, searchParams]);
  if (!isLocale(rawLocale)) notFound();
  const locale = rawLocale;
  const copy = getCommunityCopy(locale);
  if (!isSupabaseConfigured()) {
    return (
      <PageTransition pageId={`account:${locale}`}>
        <div className="page-stack community-page">
          <PageHeading eyebrow={copy.accountEyebrow} title={copy.accountTitle} lead={copy.accountLead} />
          <aside className="notice notice-caution community-notice">{copy.supabaseUnavailable}</aside>
        </div>
      </PageTransition>
    );
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return (
      <PageTransition pageId={`account:${locale}`}>
        <div className="page-stack community-page">
          <PageHeading eyebrow={copy.accountEyebrow} title={copy.accountTitle} lead={copy.accountLead} />
          <AuthPanel locale={locale} callbackError={query.auth === "callback-error"} />
        </div>
      </PageTransition>
    );
  }

  const [profileResult, preferencesResult, themesResult] = await Promise.all([
    supabase.from("profiles").select("username, display_name, bio, links, is_public").eq("user_id", user.id).maybeSingle(),
    supabase.from("user_preferences").select("locale, appearance, text_scale_percent, reduce_motion").eq("user_id", user.id).maybeSingle(),
    supabase.from("themes").select("id, title, slug, status, submitted_at").eq("owner_id", user.id).order("submitted_at", { ascending: false }).limit(20),
  ]);

  const profile = (profileResult.data as ProfileFormData | null) ?? {
    username: `moon_${user.id.replaceAll("-", "").slice(0, 12)}`,
    display_name: "",
    bio: "",
    links: [],
    is_public: false,
  };
  const preferences = (preferencesResult.data as PreferencesFormData | null) ?? {
    locale: "pt-BR" as Locale,
    appearance: "system" as const,
    text_scale_percent: 100,
    reduce_motion: false,
  };
  const themes = (themesResult.data ?? []) as Array<{ id: string; title: string; slug: string; status: keyof typeof copy.themeStatus; submitted_at: string }>;

  return (
    <PageTransition pageId={`account:${locale}`}>
      <div className="page-stack community-page">
        <PageHeading eyebrow={copy.accountEyebrow} title={copy.accountTitle} lead={copy.accountLead} />
        <aside className="notice notice-caution community-notice">{copy.legalPending}</aside>
        <div className="community-grid">
          <section className="community-card account-summary" aria-labelledby="account-summary-title">
            <div>
              <p className="eyebrow">{copy.accountWelcome}</p>
              <h2 id="account-summary-title">{copy.accountEmail}</h2>
              <p className="account-email">{user.email}</p>
              <p className="community-hint">{user.email_confirmed_at ? copy.emailConfirmed : copy.emailUnconfirmed}</p>
            </div>
            <SignOutButton locale={locale} />
          </section>

          <ProfileForm locale={locale} profile={profile} />
          <PreferencesForm locale={locale} userId={user.id} initial={preferences} />

          <section className="community-card community-card-wide" aria-labelledby="submitted-themes-title">
            <div className="community-section-heading">
              <div>
                <h2 id="submitted-themes-title">{copy.themesTitle}</h2>
                <p>{copy.themesIntro}</p>
              </div>
              <Link className="button button-primary" href={`/${locale}/account/submit-theme`}>{copy.submitTheme}</Link>
            </div>
            {themes.length === 0 ? (
              <p className="community-empty">{copy.themeEmpty}</p>
            ) : (
              <ul className="theme-submission-list">
                {themes.map((theme) => (
                  <li key={theme.id}>
                    <div>
                      <strong>{theme.title}</strong>
                      <span className="community-hint">{theme.slug}</span>
                    </div>
                    <span className="theme-status" data-state={theme.status}>{copy.themeStatus[theme.status] ?? copy.themeStatus.pending}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <aside className="notice notice-caution community-card-wide">{copy.deletionPending}</aside>
        </div>
      </div>
    </PageTransition>
  );
}
