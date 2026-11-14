import { NextResponse } from "next/server";
import { getBusinessContext } from "@/lib/business-auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const context = await getBusinessContext(request);
  if ("error" in context) return context.error;

  const { data, error } = await context.db.from("business_tax_settings")
    .select("tax_country_code,registration_status,registration_id_last4,tax_behavior,automatic_tax_enabled")
    .eq("business_id", context.business.id).maybeSingle();
  if (error) return NextResponse.json({ error: "Unable to load tax settings." }, { status: 500 });
  return NextResponse.json({
    tax: data || { tax_country_code: "GB", registration_status: "not_registered", registration_id_last4: null, tax_behavior: "exclusive", automatic_tax_enabled: false }
  });
}

export async function PATCH(request: Request) {
  const context = await getBusinessContext(request);
  if ("error" in context) return context.error;
  if (context.membership.role !== "owner") {
    return NextResponse.json({ error: "Only the business owner can change tax registration settings." }, { status: 403 });
  }

  try {
    const body = await request.json() as { registrationStatus?: unknown; registrationIdLast4?: unknown; taxBehavior?: unknown };
    const registrationStatus = body.registrationStatus;
    const taxBehavior = body.taxBehavior;
    const last4 = typeof body.registrationIdLast4 === "string" ? body.registrationIdLast4.trim() : "";
    if (!["not_registered", "pending", "registered"].includes(String(registrationStatus))) {
      return NextResponse.json({ error: "Choose a valid tax registration status." }, { status: 400 });
    }
    if (!["exclusive", "inclusive"].includes(String(taxBehavior))) {
      return NextResponse.json({ error: "Choose whether your prices include or exclude tax." }, { status: 400 });
    }
    if (last4 && !/^[A-Za-z0-9]{4}$/.test(last4)) {
      return NextResponse.json({ error: "Enter only the final four characters of the registration reference." }, { status: 400 });
    }

    const { data, error } = await context.db.from("business_tax_settings").upsert({
      business_id: context.business.id,
      tax_country_code: "GB",
      registration_status: registrationStatus,
      registration_id_last4: last4 || null,
      tax_behavior: taxBehavior,
      updated_at: new Date().toISOString()
    }, { onConflict: "business_id" })
      .select("tax_country_code,registration_status,registration_id_last4,tax_behavior,automatic_tax_enabled").single();
    if (error) throw error;

    return NextResponse.json({
      tax: data,
      message: "Tax registration details saved. Automatic tax calculation remains inactive until the payment provider and tax setup are verified."
    });
  } catch (error) {
    console.error("business_tax_settings_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not save tax settings." }, { status: 500 });
  }
}
