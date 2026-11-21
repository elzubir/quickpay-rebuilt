import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { checkPublicRateLimit } from "@/lib/public-rate-limit";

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
    const allowed = await checkPublicRateLimit(db, request, "business_link_status", 30, 60);
    if (!allowed) {
      return NextResponse.json({ error: "Please wait before checking payment status again." }, { status: 429, ...noStore });
    }

    // The public token scopes the lookup to one business; inactive or expired
    // links can still display the result of a payment that was already made.
    const { data: link, error: linkError } = await db.from("business_payment_links")
      .select("id,business_id")
      .eq("public_token", token)
      .maybeSingle();
    if (linkError || !link) {
      return NextResponse.json({ error: "Payment status is unavailable." }, { status: 404, ...noStore });
    }

    const { data: attempt, error: attemptError } = await db.from("business_payment_checkouts")
      .select("status,completed_at")
      .eq("business_id", link.business_id)
      .eq("payment_link_id", link.id)
      .eq("provider", "stripe")
      .eq("provider_checkout_id", sessionId)
      .maybeSingle();
    if (attemptError) throw attemptError;
    if (!attempt) return NextResponse.json({ status: "pending" }, noStore);

    const status = attempt.status === "completed" || attempt.status === "failed" || attempt.status === "expired"
      ? attempt.status
      : "pending";
    return NextResponse.json({
      status,
      confirmedAt: status === "completed" ? attempt.completed_at : null
    }, noStore);
  } catch (error) {
    console.error("business_payment_link_status_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Payment status is temporarily unavailable." }, { status: 503, ...noStore });
  }
}
