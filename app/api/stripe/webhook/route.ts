import { NextResponse } from "next/server";
import Stripe from "stripe";
import { supabaseAdmin } from "@/lib/supabase-admin";
export const runtime = "nodejs";
export async function POST(request: Request) {
  const secret = process.env.STRIPE_SECRET_KEY; const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !webhookSecret) return NextResponse.json({ error: "Webhook is not configured." }, { status: 503 });
  const signature = request.headers.get("stripe-signature"); if (!signature) return NextResponse.json({ error: "Missing signature." }, { status: 400 });
  const rawBody = await request.text(); let event: Stripe.Event;
  try { event = new Stripe(secret, { apiVersion: "2026-09-30.endive" }).webhooks.constructEvent(rawBody, signature, webhookSecret); } catch { return NextResponse.json({ error: "Invalid webhook signature." }, { status: 400 }); }
  try {
    const db = supabaseAdmin();
    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.payment_status === "paid" && session.amount_total && session.amount_total > 0) {
        const { error } = await db.from("payment_transactions").upsert({ stripe_session_id: session.id, stripe_payment_intent_id: typeof session.payment_intent === "string" ? session.payment_intent : null, amount_pence: session.amount_total, currency: (session.currency || "gbp").toUpperCase(), status: "paid", staff_id: session.metadata?.staff_id || null, reference: session.metadata?.reference || null, paid_at: new Date().toISOString() }, { onConflict: "stripe_session_id", ignoreDuplicates: true });
        if (error) throw error;
      }
    } else if (event.type === "charge.refunded") {
      const charge = event.data.object as Stripe.Charge;
      if (charge.payment_intent) {
        const intentId = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent.id;
        const { error } = await db.from("payment_transactions").update({ status: charge.refunded ? "refunded" : "paid", refunded_pence: charge.amount_refunded, updated_at: new Date().toISOString() }).eq("stripe_payment_intent_id", intentId);
        if (error) throw error;
      }
    }
    return NextResponse.json({ received: true });
  } catch (error) { console.error("webhook_ledger_error", error instanceof Error ? error.message : "unknown"); return NextResponse.json({ error: "Ledger update failed; provider will retry." }, { status: 500 }); }
}
