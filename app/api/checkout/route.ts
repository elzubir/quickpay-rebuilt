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
    // Let Stripe Dashboard dynamic payment methods choose eligible methods, including Apple Pay and Google Pay.
    // Do not set a payment-method allowlist; it overrides Dashboard-managed method selection.
    const stripe = new Stripe(secret, { apiVersion: "2026-09-30.endive" });
    const configuredSiteUrl = process.env.NEXT_PUBLIC_APP_URL;
    const siteUrl = configuredSiteUrl?.startsWith("https://")
      ? configuredSiteUrl.replace(/\/+$/, "")
      : "https://quickpay-rebuilt.vercel.app";
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      success_url: `${siteUrl}/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${siteUrl}/?payment=cancelled`,
      metadata: {
        reference,
        staff_id: staffId || ""
      },
      billing_address_collection: "auto",
      phone_number_collection: { enabled: false },
      automatic_tax: { enabled: false },
      submit_type: "auto",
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
    if (!session.url) throw new Error("Stripe did not return a hosted Checkout URL.");
    return NextResponse.json({ url: session.url });
  } catch (error) {
    console.error("checkout_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "We could not start checkout. Check the payment setup and try again." }, { status: 500 });
  }
}
