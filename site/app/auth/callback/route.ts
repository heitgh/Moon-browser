import { NextRequest, NextResponse } from "next/server";
import { DEFAULT_LOCALE } from "@/lib/i18n";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

function safeDestination(request: NextRequest) {
  const fallback = new URL(`/${DEFAULT_LOCALE}/account`, request.url);
  const requested = request.nextUrl.searchParams.get("next");
  if (!requested || !requested.startsWith("/")) return fallback;

  const destination = new URL(requested, request.url);
  const allowedPath = /^\/(?:pt-BR|en|es)\/account(?:\/recover)?\/?$/.test(destination.pathname);
  return destination.origin === request.nextUrl.origin && allowedPath ? destination : fallback;
}

export async function GET(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(new URL(`/${DEFAULT_LOCALE}/account?auth=callback-error`, request.url));
  }

  const code = request.nextUrl.searchParams.get("code");
  if (code && code.length <= 4096) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(safeDestination(request));
  }

  return NextResponse.redirect(new URL(`/${DEFAULT_LOCALE}/account?auth=callback-error`, request.url));
}
