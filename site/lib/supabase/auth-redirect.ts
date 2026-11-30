export function getAuthRedirectUrl(nextPath: string) {
  const base = process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL ?? `${window.location.origin}/auth/callback`;
  const callback = new URL(base, window.location.origin);
  callback.searchParams.set("next", nextPath);
  return callback.toString();
}
