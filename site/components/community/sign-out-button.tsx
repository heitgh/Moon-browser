"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useSWRConfig } from "swr";
import { getCommunityCopy } from "@/lib/community-copy";
import type { Locale } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";

export function SignOutButton({ locale }: { locale: Locale }) {
  const copy = getCommunityCopy(locale);
  const router = useRouter();
  const { mutate } = useSWRConfig();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [hasError, setHasError] = useState(false);

  async function signOut() {
    setIsSigningOut(true);
    setHasError(false);
    try {
      const { error } = await createClient().auth.signOut();
      if (error) throw error;
      await mutate("moon-site-preferences", null, { revalidate: false });
      router.replace(`/${locale}/account`);
      router.refresh();
    } catch {
      setHasError(true);
    } finally {
      setIsSigningOut(false);
    }
  }

  return (
    <div className="community-form">
      {hasError ? <p className="community-message community-message-error" role="alert">{copy.signInError}</p> : null}
      <button type="button" className="button button-secondary" onClick={() => void signOut()} disabled={isSigningOut}>{isSigningOut ? copy.working : copy.signOut}</button>
    </div>
  );
}
