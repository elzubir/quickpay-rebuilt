import { digestIp } from "@/lib/pin-auth";
import { supabaseAdmin } from "@/lib/supabase-admin";

type AdminDb = ReturnType<typeof supabaseAdmin>;

/**
 * Uses a database advisory lock and a rolling time window so concurrent
 * requests cannot bypass a simple read-then-insert rate limit.
 * Fails closed if the migration or database is unavailable.
 */
export async function checkPublicRateLimit(
  db: AdminDb,
  request: Request,
  scope: string,
  limit: number,
  windowSeconds: number
): Promise<boolean> {
  const ip = request.headers.get("x-real-ip")?.trim()
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || "unknown";
  const { data, error } = await db.rpc("quickpay_allow_public_request", {
    p_scope: scope,
    p_ip_hash: digestIp(ip),
    p_limit: limit,
    p_window_seconds: windowSeconds
  });
  if (error) throw new Error("Public request rate limiting is unavailable.");
  return data === true;
}
