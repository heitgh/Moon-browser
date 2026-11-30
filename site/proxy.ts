import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_LOCALE } from "@/lib/i18n";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  const sessionResponse = await updateSession(request);
  if (request.nextUrl.pathname !== "/") return sessionResponse;

  const destination = request.nextUrl.clone();
  destination.pathname = `/${DEFAULT_LOCALE}`;
  const redirect = NextResponse.redirect(destination);
  sessionResponse.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
