import { NextResponse } from "next/server";
import Stripe from "stripe";
import { supabaseAdmin } from "@/lib/supabase-admin";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const body = await request.json() as { amount?: unknown; reference?: unknown; staffId?: unknown };
    const amount = typeof body.amount === "string" || typeof body.amount === "number" ? Number(body.amount) : NaN;
    if (!Number.isFinite(amount) || amount < 0.5 || amount > 10000) return NextResponse.json({ error: "Enter an amount between £0.50 and £10,000." }, { status: 400 });
    const reference = typeof body.reference === "string" ? body.reference.trim().slice(0, 120) : "";
    const staffId = typeof body.staffId === "string" && body.staffId.trim() ? body.staffId.trim() : null;
    if (staffId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(staffId)) return NextResponse.json({ error: "The staff code is invalid." }, { status: 400 });
    const secret = process.env.STRIPE_SECRET_KEY;
    if (!secret) return NextResponse.json({ error: "Payments are not configured yet. Please contact the business." }, { status: 503 });
    if (staffId) {
      const db = supabaseAdmin();
      const { data, error } = await db.from("staff_profiles").select("id,active").eq("id", staffId).maybeSingle();
      if (error || !data || data.active !== true) return NextResponse.json({ error: "That staff code is not active." }, { status: 400 });
    }
    // Apple Pay and Google Pay are wallet options provided through Stripe's card payment method.
    // Explicitly allowing card-backed payments prevents Stripe from resolving an empty payment-method set.
    // Eligible customers can still see Apple Pay / Google Pay wallet buttons when enabled in Stripe.
    const stripe = new Stripe(secret, { apiVersion: "2026-09-30.endive" });
    const session = await stripe.checkout.sessions.create({
      ui_mode: "form",
      mode: "payment",
      allowed_payment_method_types: ["card"],
      billing_address_collection: "auto",
      phone_number_collection: { enabled: false },
      automatic_tax: { enabled: false },
      submit_type: "auto",
      integration_identifier: "custom_embedded_web_0001",
      line_items: [{
        price_data: {
          currency: "gbp",
          unit_amount: Math.round(amount * 100),
          product_data: {
            name: "QuickPay service payment",
            description: reference ? `Reference: ${reference}` : "Payment"
          }
        },
        quantity: 1
      }]
    });
    return NextResponse.json({ client_secret: session.client_secret });
  } catch (error) {
    console.error("checkout_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "We could not start checkout. Check the payment setup and try again." }, { status: 500 });
  }
}
