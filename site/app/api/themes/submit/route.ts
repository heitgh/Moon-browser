import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { validateMoonTheme, MoonThemeValidationError } from "@/lib/moon-theme-contract";
import { getReleaseCatalog } from "@/lib/release-catalog";
import { PayloadTooLargeError, readJsonLimited } from "@/lib/server/read-json-limited";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient as createSessionClient } from "@/lib/supabase/server";
import { isSupabaseAdminConfigured } from "@/lib/supabase/config";

export const runtime = "nodejs";

const BUCKET = "theme-submissions";
const MAX_THEME_BYTES = 8 * 1024 * 1024;

function respond(code: string, status: number) {
  return NextResponse.json({ code }, { status, headers: { "Cache-Control": "no-store" } });
}

function isObjectPathForUser(value: unknown, userId: string): value is string {
  if (typeof value !== "string" || !/^[0-9a-f-]{36}$/i.test(userId)) return false;
  const filePattern = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.]moontheme";
  return new RegExp(`^${userId}/${filePattern}$`, "i").test(value);
}

function validationCode(error: MoonThemeValidationError) {
  if (error.code === "archive-size") return "archive_too_large";
  if (error.code === "incompatible") return "incompatible";
  return "invalid_theme";
}

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) return respond("invalid_origin", 403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return respond("invalid_content_type", 415);
  if (!isSupabaseAdminConfigured()) return respond("service_unavailable", 503);

  let payload: unknown;
  try {
    payload = await readJsonLimited(request, 2048);
  } catch (error) {
    return respond(error instanceof PayloadTooLargeError ? "payload_too_large" : "invalid_request", error instanceof PayloadTooLargeError ? 413 : 400);
  }

  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return respond("invalid_request", 400);
  const objectPath = (payload as Record<string, unknown>).objectPath;

  const sessionClient = await createSessionClient();
  const { data: { user }, error: authError } = await sessionClient.auth.getUser();
  if (authError || !user) return respond("unauthorized", 401);
  if (!isObjectPathForUser(objectPath, user.id)) return respond("invalid_request", 400);
  const safeObjectPath = objectPath as string;

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    return respond("service_unavailable", 503);
  }

  async function discardUpload() {
    await admin.storage.from(BUCKET).remove([safeObjectPath]);
  }

  if (!user.email_confirmed_at) {
    await discardUpload();
    return respond("email_unconfirmed", 403);
  }

  const { data: archiveFile, error: downloadError } = await sessionClient.storage.from(BUCKET).download(safeObjectPath);
  if (downloadError || !archiveFile) {
    await discardUpload();
    return respond("invalid_request", 404);
  }

  if (archiveFile.size === 0 || archiveFile.size > MAX_THEME_BYTES) {
    await discardUpload();
    return respond("archive_too_large", 413);
  }

  const archive = new Uint8Array(await archiveFile.arrayBuffer());
  const catalog = await getReleaseCatalog();
  const latestRelease = catalog.releases[0];
  const moonVersion = latestRelease?.tag.replace(/^v/, "");
  if (!moonVersion) {
    await discardUpload();
    return respond("release_unavailable", 503);
  }

  let validated;
  try {
    validated = validateMoonTheme(archive, moonVersion);
  } catch (error) {
    await discardUpload();
    if (error instanceof MoonThemeValidationError) return respond(validationCode(error), 422);
    return respond("invalid_theme", 422);
  }

  const digest = createHash("sha256").update(archive).digest("hex");
  const { error: registrationError } = await admin.rpc("register_theme_submission", {
    p_owner_id: user.id,
    p_package_id: validated.manifest.id,
    p_slug: validated.manifest.slug,
    p_title: validated.manifest.name,
    p_description: validated.manifest.description ?? "",
    p_version: validated.manifest.version,
    p_schema_version: validated.manifest.schemaVersion,
    p_manifest: validated.manifest,
    p_tokens: validated.tokens,
    p_package_trust: validated.trust,
    p_signature_key_id: validated.keyId,
    p_archive_path: safeObjectPath,
    p_archive_sha256: digest,
    p_archive_bytes: archive.byteLength,
    p_assets: validated.manifest.assets,
  });

  if (registrationError) {
    await discardUpload();
    if (registrationError.code === "23505") return respond("duplicate_version", 409);
    if (registrationError.message.includes("theme_removed")) return respond("theme_unavailable", 409);
    return respond("submission_error", 500);
  }

  return NextResponse.json({ status: "pending" }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
