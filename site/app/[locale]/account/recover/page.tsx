import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeading } from "@/components/page-heading";
import { PageTransition } from "@/components/page-transition";
import { RecoveryPanel } from "@/components/community/recovery-panel";
import { getCommunityCopy } from "@/lib/community-copy";
import { isLocale, type Locale } from "@/lib/i18n";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ mode?: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : "pt-BR";
  const copy = getCommunityCopy(locale);
  return { title: `${copy.resetTitle} · Moon Browser`, robots: { index: false, follow: false } };
}

export default async function RecoverAccountPage({ params, searchParams }: PageProps) {
  const [{ locale: rawLocale }, query] = await Promise.all([params, searchParams]);
  if (!isLocale(rawLocale)) notFound();
  const locale = rawLocale;
  const copy = getCommunityCopy(locale);
  const mode = query.mode === "update" ? "update" : "request";

  return (
    <PageTransition pageId={`account-recover:${locale}:${mode}`}>
      <div className="page-stack community-page">
        <PageHeading eyebrow={copy.accountEyebrow} title={mode === "request" ? copy.resetTitle : copy.newPassword} lead={mode === "request" ? copy.resetLead : copy.passwordUpdateLead} />
        {isSupabaseConfigured() ? <RecoveryPanel locale={locale} mode={mode} /> : <aside className="notice notice-caution community-notice">{copy.supabaseUnavailable}</aside>}
      </div>
    </PageTransition>
  );
}
