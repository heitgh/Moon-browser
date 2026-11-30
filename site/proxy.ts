import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_LOCALE } from "@/lib/i18n";

export function proxy(request: NextRequest) {
  if (request.nextUrl.pathname !== "/") {
    return NextResponse.next();
  }

  const destination = request.nextUrl.clone();
  destination.pathname = `/${DEFAULT_LOCALE}`;
  return NextResponse.redirect(destination);
}

export const config = {
  matcher: ["/"],
};
