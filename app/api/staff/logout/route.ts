import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { STAFF_SESSION_COOKIE } from "@/lib/staff-auth";

export const runtime = "nodejs";
function readCookie(request: Request) {
  const entry = (request.headers.get("cookie") || "").split(";").map(v => v.trim()).find(v => v.startsWith(STAFF_SESSION_COOKIE + "="));
  if (!entry) return "";
  try { return decodeURIComponent(entry.slice(STAFF_SESSION_COOKIE.length + 1)); }
  catch { return ""; }
}
export async function POST(request: Request) {
  const secret = readCookie(request);
  let revocationFailed = false;
  if (secret) {
    const hash = createHash("sha256").update(secret).digest("hex");
    try {
      const { error } = await supabaseAdmin().from("quickpay_staff_sessions")
        .update({ revoked_at: new Date().toISOString(), revoked_reason: "signed_out" })
        .eq("token_hash", hash).is("revoked_at", null);
      revocationFailed = Boolean(error);
      if (error) console.error("staff_logout_revoke_error", error.message);
    } catch (error) {
      revocationFailed = true;
      console.error("staff_logout_revoke_error", error instanceof Error ? error.message : "unknown");
    }
  }
  // Always clear this browser cookie, but do not report a secure sign-out if
  // the server-side session registry could not confirm revocation.
  const response = NextResponse.json(
    revocationFailed
      ? { ok: false, error: "This browser was signed out locally, but server-side revocation could not be confirmed. Contact the workspace owner before using this session again." }
      : { ok: true },
    { status: revocationFailed ? 503 : 200 }
  );
  response.cookies.set({ name: STAFF_SESSION_COOKIE, value: "", httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
  return response;
}
