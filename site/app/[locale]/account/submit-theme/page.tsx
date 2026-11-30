import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeading } from "@/components/page-heading";
import { PageTransition } from "@/components/page-transition";
import { AuthPanel } from "@/components/community/auth-panel";
import { ThemeSubmissionForm } from "@/components/community/theme-submission-form";
import { getCommunityCopy } from "@/lib/community-copy";
import { isLocale, type Locale } from "@/lib/i18n";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : "pt-BR";
  const copy = getCommunityCopy(locale);
  return { title: `${copy.submitTheme} · Moon Browser`, description: copy.themesIntro, robots: { index: false, follow: false } };
}

export default async function SubmitThemePage({ params }: PageProps) {
  const { locale: rawLocale } = await params;
  if (!isLocale(rawLocale)) notFound();
  const locale = rawLocale;
  const copy = getCommunityCopy(locale);
  if (!isSupabaseConfigured()) {
    return (
      <PageTransition pageId={`submit-theme:${locale}`}>
        <div className="page-stack community-page">
          <PageHeading eyebrow={copy.accountEyebrow} title={copy.submitTheme} lead={copy.themesIntro} />
          <aside className="notice notice-caution community-notice">{copy.supabaseUnavailable}</aside>
        </div>
      </PageTransition>
    );
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  return (
    <PageTransition pageId={`submit-theme:${locale}`}>
      <div className="page-stack community-page">
        <PageHeading eyebrow={copy.accountEyebrow} title={copy.submitTheme} lead={copy.themesIntro} />
        {user ? (
          <>
            {!user.email_confirmed_at ? <aside className="notice notice-caution community-notice">{copy.emailUnconfirmed}</aside> : null}
            <ThemeSubmissionForm locale={locale} />
          </>
        ) : <AuthPanel locale={locale} />}
      </div>
    </PageTransition>
  );
}
