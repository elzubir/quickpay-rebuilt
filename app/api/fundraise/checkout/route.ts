import { NextResponse } from "next/server";
import Stripe from "stripe";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { checkPublicRateLimit } from "@/lib/public-rate-limit";
import { getStripeTestSecret } from "@/lib/stripe-test-mode.mjs";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const body = await request.json() as { amount?: number; name?: string; email?: string; message?: string; anonymous?: boolean };
    const amount = Number(body.amount);
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!Number.isFinite(amount) || amount < 1 || amount > 1000 || Math.round(amount * 100) !== amount * 100) return NextResponse.json({ error: "Choose an amount between £1 and £1,000." }, { status: 400 });
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    const idempotencyKey = request.headers.get("idempotency-key")?.trim() || "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey)) return NextResponse.json({ error: "Refresh the form and try checkout again." }, { status: 400 });
    const db = supabaseAdmin();
    const allowed = await checkPublicRateLimit(db, request, "fundraising_checkout", 8, 60);
    if (!allowed) return NextResponse.json({ error: "Too many checkout attempts. Please wait a minute and try again." }, { status: 429 });
    const secret = getStripeTestSecret();
    if (!secret) return NextResponse.json({ error: "Fundraiser checkout is currently locked to Stripe test mode." }, { status: 503 });
    const base = process.env.NEXT_PUBLIC_APP_URL?.startsWith("https://") ? process.env.NEXT_PUBLIC_APP_URL.replace(/\/+$/, "") : "https://quickpay-rebuilt.vercel.app";
    const stripe = new Stripe(secret);
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      success_url: `${base}/fundraise/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/fundraise?payment=cancelled#support`,
      customer_email: email,
      client_reference_id: "quickpay-barcelona-fundraiser",
      metadata: { fundraiser: "barcelona_espanyol_2027", supporter_name: (body.name || "").trim().slice(0, 80), supporter_email: email, supporter_message: (body.message || "").trim().slice(0, 300), anonymous: String(body.anonymous === true) },
      payment_intent_data: { metadata: { fundraiser: "barcelona_espanyol_2027" } },
      line_items: [{ price_data: { currency: "gbp", unit_amount: Math.round(amount * 100), product_data: { name: "Barcelona football training fundraiser", description: "Voluntary contribution towards the £10,000 Barcelona training-trip goal." } }, quantity: 1 }]
    }, { idempotencyKey });
    if (!session.url) throw new Error("No checkout URL returned.");
    return NextResponse.json({ url: session.url });
  } catch (error) {
    console.error("fundraise_checkout_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not start checkout. Please try again." }, { status: 500 });
  }
}