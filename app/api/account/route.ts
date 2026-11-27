import { NextResponse } from "next/server";
import { getBusinessUser } from "@/lib/business-auth";

export const runtime = "nodejs";

function hasRecentAuthentication(request: Request) {
  const authorization = request.headers.get("authorization")?.trim() ?? "";
  const token = authorization.toLowerCase().startsWith("bearer ") ? authorization.slice(7).trim() : "";
  if (!token) return false;
  try {
    const segment = token.split(".")[1];
    if (!segment) return false;
    const payload = JSON.parse(Buffer.from(segment, "base64url").toString("utf8")) as { auth_time?: unknown };
    const authTime = Number(payload.auth_time);
    const ageSeconds = Date.now() / 1000 - authTime;
    return Number.isFinite(authTime) && ageSeconds >= 0 && ageSeconds <= 10 * 60;
  } catch {
    return false;
  }
}

export async function DELETE(request: Request) {
  const auth = await getBusinessUser(request);
  if ("error" in auth) return auth.error;
  if (!hasRecentAuthentication(request)) {
    return NextResponse.json({ error: "For security, re-enter your password before deleting your account.", code: "reauth_required" }, { status: 403 });
  }

  try {
    const body = await request.json() as { confirmationEmail?: unknown; confirmationPhrase?: unknown };
    const confirmationEmail = typeof body.confirmationEmail === "string" ? body.confirmationEmail.trim().toLowerCase() : "";
    const confirmationPhrase = typeof body.confirmationPhrase === "string" ? body.confirmationPhrase.trim() : "";
    if (confirmationPhrase !== "DELETE MY ACCOUNT" || confirmationEmail !== (auth.user.email || "").toLowerCase()) {
      return NextResponse.json({ error: "Enter your account email and DELETE MY ACCOUNT exactly as shown." }, { status: 400 });
    }

    const [ownedBusinesses, memberships, staffProfile] = await Promise.all([
      auth.db.from("businesses").select("id", { count: "exact", head: true }).eq("owner_user_id", auth.user.id),
      auth.db.from("business_members").select("id", { count: "exact", head: true }).eq("user_id", auth.user.id),
      auth.db.from("staff_profiles").select("id").eq("id", auth.user.id).maybeSingle()
    ]);
    if (ownedBusinesses.error || memberships.error || staffProfile.error) throw ownedBusinesses.error || memberships.error || staffProfile.error;

    if ((ownedBusinesses.count || 0) > 0 || (memberships.count || 0) > 0) {
      return NextResponse.json({
        error: "This account still owns or belongs to a business workspace. Close or transfer every workspace before deleting the account."
      }, { status: 409 });
    }

    if (staffProfile.data) {
      const { count, error } = await auth.db.from("payment_transactions")
        .select("id", { count: "exact", head: true }).eq("staff_id", auth.user.id);
      if (error) throw error;
      if ((count || 0) > 0) {
        return NextResponse.json({
          error: "This account is linked to payment history. QuickPay will preserve that attribution and cannot delete the linked staff identity automatically."
        }, { status: 409 });
      }
    }

    // Revoke the QuickPay device-session registry before deleting the Auth user.
    // Supabase access JWTs can remain cryptographically valid until expiry;
    // every protected business route checks this registry on each request.
    const { error: revokeSessionsError } = await auth.db.from("quickpay_business_sessions")
      .update({
        revoked_at: new Date().toISOString(),
        revoked_reason: "account_deleted"
      })
      .eq("user_id", auth.user.id)
      .is("revoked_at", null);
    if (revokeSessionsError) throw revokeSessionsError;

    const { error: deleteError } = await auth.db.auth.admin.deleteUser(auth.user.id);
    if (deleteError) throw deleteError;
    return NextResponse.json({ ok: true, message: "Your QuickPay account has been deleted." });
  } catch (error) {
    console.error("account_delete_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not delete this account. Contact support if the problem continues." }, { status: 500 });
  }
}
