import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { checkPublicRateLimit } from "@/lib/public-rate-limit";
import { findPublicBusinessQr } from "@/lib/public-business-qr";

export const runtime = "nodejs";
const noStore = { headers: { "Cache-Control": "no-store" } };

export async function GET(request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const sessionId = new URL(request.url).searchParams.get("session_id")?.trim() || "";
  if (!/^[a-f0-9]{64}$/.test(token) || !/^cs_test_[A-Za-z0-9]+$/.test(sessionId)) {
    return NextResponse.json({ error: "Payment status is unavailable." }, { status: 404, ...noStore });
  }

  try {
    const db = supabaseAdmin();
    const allowed = await checkPublicRateLimit(db, request, "business_checkout_status", 30, 60);
    if (!allowed) return NextResponse.json({ error: "Please wait before checking payment status again." }, { status: 429, ...noStore });

    const qr = await findPublicBusinessQr(db, token, true);
    if (!qr) return NextResponse.json({ error: "Payment status is unavailable." }, { status: 404, ...noStore });

    let query = db.from("business_payment_checkouts")
      .select("status,completed_at,updated_at")
      .eq("business_id", qr.business_id)
      .eq("provider", "stripe")
      .eq("provider_checkout_id", sessionId);
    query = qr.legacy
      ? query.eq("staff_id", qr.staff_id)
      : query.eq("qr_code_id", qr.id);
    const { data: attempt, error } = await query.maybeSingle();
    if (error) throw error;
    if (!attempt) return NextResponse.json({ status: "pending" }, noStore);

    const paymentStatus = attempt.status === "completed" || attempt.status === "failed" || attempt.status === "expired"
      ? attempt.status : "pending";
    return NextResponse.json({
      status: paymentStatus,
      confirmedAt: paymentStatus === "completed" ? attempt.completed_at : null
    }, noStore);
  } catch (error) {
    console.error("business_checkout_status_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Payment status is temporarily unavailable." }, { status: 503, ...noStore });
  }
}
