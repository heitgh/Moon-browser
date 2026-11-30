import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient as createSessionClient } from "@/lib/supabase/server";
import { PayloadTooLargeError, readJsonLimited } from "@/lib/server/read-json-limited";
import { isSupabaseAdminConfigured } from "@/lib/supabase/config";

export const runtime = "nodejs";

const reservedUsernames = new Set(["admin", "account", "api", "community", "themes", "u", "auth", "legal"]);

function respond(code: string, status: number) {
  return NextResponse.json({ code }, { status, headers: { "Cache-Control": "no-store" } });
}

function cleanText(value: unknown, maximum: number) {
  if (typeof value !== "string") return null;
  return value.normalize("NFKC").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, maximum);
}

function validExternalLink(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && url.hostname.includes(".") && url.toString().length <= 300;
  } catch {
    return false;
  }
}

export async function PATCH(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) return respond("invalid_origin", 403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return respond("invalid_content_type", 415);
  if (!isSupabaseAdminConfigured()) return respond("service_unavailable", 503);

  let payload: unknown;
  try {
    payload = await readJsonLimited(request, 8192);
  } catch (error) {
    return respond(error instanceof PayloadTooLargeError ? "payload_too_large" : "invalid_profile", error instanceof PayloadTooLargeError ? 413 : 400);
  }

  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return respond("invalid_profile", 400);
  const input = payload as Record<string, unknown>;
  const username = cleanText(input.username, 24)?.toLowerCase() ?? "";
  const displayName = cleanText(input.displayName, 80);
  const bio = cleanText(input.bio, 280);
  const isPublic = input.isPublic;
  const rawLinks = input.links;

  if (
    !/^[a-z0-9][a-z0-9_-]{2,23}$/.test(username)
    || reservedUsernames.has(username)
    || displayName === null
    || bio === null
    || typeof isPublic !== "boolean"
    || !Array.isArray(rawLinks)
    || rawLinks.length > 5
  ) return respond("invalid_profile", 400);

  const links = rawLinks.map((value) => cleanText(value, 300));
  if (links.some((value) => value === null || !validExternalLink(value))) return respond("invalid_profile", 400);

  const sessionClient = await createSessionClient();
  const { data: { user }, error: authError } = await sessionClient.auth.getUser();
  if (authError || !user) return respond("unauthorized", 401);
  if (!user.email_confirmed_at) return respond("email_unconfirmed", 403);

  try {
    const admin = createAdminClient();
    const { data: existing, error: lookupError } = await admin
      .from("profiles")
      .select("user_id")
      .eq("username", username)
      .neq("user_id", user.id)
      .maybeSingle();
    if (lookupError) return respond("profile_error", 500);
    if (existing) return respond("username_taken", 409);

    const { error: updateError } = await admin.from("profiles").upsert({
      user_id: user.id,
      username,
      display_name: displayName,
      bio,
      links: links as string[],
      is_public: isPublic,
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id" });

    if (updateError?.code === "23505") return respond("username_taken", 409);
    if (updateError) return respond("profile_error", 500);
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return respond("profile_error", 500);
  }
}
