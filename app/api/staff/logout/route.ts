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
  if (secret) {
    const hash = createHash("sha256").update(secret).digest("hex");
    try {
      await supabaseAdmin().from("quickpay_staff_sessions")
        .update({ revoked_at: new Date().toISOString(), revoked_reason: "signed_out" })
        .eq("token_hash", hash).is("revoked_at", null);
    } catch { /* Clear the local cookie even if the registry is temporarily unavailable. */ }
  }
  const response = NextResponse.json({ ok: true });
  response.cookies.set({ name: STAFF_SESSION_COOKIE, value: "", httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
  return response;
}
