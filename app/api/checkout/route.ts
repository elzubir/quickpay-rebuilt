import { NextResponse } from "next/server";
import Stripe from "stripe";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { checkPublicRateLimit } from "@/lib/public-rate-limit";
import { getStripeTestSecret } from "@/lib/stripe-test-mode.mjs";
export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const b = await request.json() as { amount?: unknown; reference?: unknown; staffId?: unknown; customerEmail?: unknown; donationAmount?: unknown };
    const amount = typeof b.amount === "string" || typeof b.amount === "number" ? Number(b.amount) : NaN;
    const idempotencyKey = request.headers.get("idempotency-key")?.trim() || "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey)) return NextResponse.json({ error: "Refresh the checkout and try again." }, { status: 400 });
    if (!Number.isFinite(amount) || amount < 0.5 || amount > 10000 || Math.round(amount * 100) !== amount * 100) return NextResponse.json({ error: "Enter a service payment between £0.50 and £10,000." }, { status: 400 });
    const donationAmount = b.donationAmount === undefined ? 0 : Number(b.donationAmount);
    if (![0, 1, 2, 5, 10, 20].includes(donationAmount)) return NextResponse.json({ error: "Choose one of the available optional fundraiser contributions." }, { status: 400 });
    const basePence = Math.round(amount * 100);
    const donationPence = Math.round(donationAmount * 100);
    const reference = typeof b.reference === "string" ? b.reference.trim().slice(0, 120) : "";
    const customerEmail = typeof b.customerEmail === "string" ? b.customerEmail.trim().toLowerCase().slice(0, 254) : "";
    if (customerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) return NextResponse.json({ error: "Enter a valid email address or leave it blank." }, { status: 400 });
    if (donationPence > 0 && !customerEmail) return NextResponse.json({ error: "Enter an email address to receive the fundraiser contribution receipt." }, { status: 400 });
    const db = supabaseAdmin();
    const allowed = await checkPublicRateLimit(db, request, "legacy_checkout", 8, 60);
    if (!allowed) return NextResponse.json({ error: "Too many checkout attempts. Please wait a minute and try again." }, { status: 429 });
    const staffId = typeof b.staffId === "string" && b.staffId.trim() ? b.staffId.trim() : null;
    if (staffId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(staffId)) return NextResponse.json({ error: "The staff code is invalid." }, { status: 400 });
    const secret = getStripeTestSecret();
    if (!secret) return NextResponse.json({ error: "QuickPay checkout is currently locked to Stripe test mode. Configure a dedicated sk_test_ key to run test payments." }, { status: 503 });
    if (staffId) {
      const { data, error } = await db.from("staff_profiles").select("id,active,role,business_id").eq("id", staffId).maybeSingle();
      if (error || !data || data.active !== true || data.role !== "staff" || data.business_id !== null) return NextResponse.json({ error: "That staff code does not belong to the legacy QuickPay checkout. Use the business payment QR code instead." }, { status: 400 });
    }
    const stripe = new Stripe(secret);
    const configured = process.env.NEXT_PUBLIC_APP_URL;
    const site = configured?.startsWith("https://") ? configured.replace(/\/+$/, "") : "https://quickpay-rebuilt.vercel.app";
    const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [{
      price_data: { currency: "gbp", unit_amount: basePence, product_data: { name: "QuickPay service payment", description: reference ? `Reference: ${reference}` : "Payment" } },
      quantity: 1
    }];
    if (donationPence > 0) lineItems.push({
      price_data: { currency: "gbp", unit_amount: donationPence, product_data: { name: "Barcelona football fundraiser contribution", description: "Optional contribution towards the £10,000 Barcelona training-trip goal by February 2027." } },
      quantity: 1
    });
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      success_url: `${site}/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${site}/?payment=cancelled`,
      ...(customerEmail ? { customer_email: customerEmail } : {}),
      metadata: { quickpay_checkout: "legacy", reference, staff_id: staffId || "", customer_email: customerEmail, base_amount_pence: String(basePence), fundraiser_donation_pence: String(donationPence), fundraiser: donationPence > 0 ? "barcelona_espanyol_2027" : "" },
      payment_intent_data: { metadata: { quickpay_checkout: "legacy", reference, staff_id: staffId || "", base_amount_pence: String(basePence), fundraiser_donation_pence: String(donationPence), fundraiser: donationPence > 0 ? "barcelona_espanyol_2027" : "" } },
      billing_address_collection: "auto",
      phone_number_collection: { enabled: false },
      // Keep automatic tax disabled until the tax amount is explicitly modelled
      // in the ledger. The verified webhook intentionally requires service +
      // donation metadata to equal Stripe's final Checkout total.
      automatic_tax: { enabled: false },
      submit_type: "auto",
      line_items: lineItems
    }, { idempotencyKey });
    if (!session.url) throw new Error("Stripe did not return a hosted Checkout URL.");
    return NextResponse.json({ url: session.url });
  } catch (e) {
    console.error("checkout_error", e instanceof Error ? e.message : "unknown");
    return NextResponse.json({ error: "We could not start checkout. Check the payment setup and try again." }, { status: 500 });
  }
}