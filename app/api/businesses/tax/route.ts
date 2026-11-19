import { NextResponse } from "next/server";
import { getBusinessContext, hasBusinessPermission } from "@/lib/business-auth";

export const runtime = "nodejs";
const schemes = ["standard", "flat_rate", "cash_accounting", "annual_accounting"];

export async function GET(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!hasBusinessPermission(context, "tax.view")) return NextResponse.json({ error: "You do not have permission to view tax settings." }, { status: 403 });
  const { data, error } = await context.db.from("business_tax_settings")
    .select("tax_country_code,registration_status,registration_id_last4,tax_behavior,vat_scheme,automatic_tax_enabled")
    .eq("business_id", context.business.id).maybeSingle();
  if (error) return NextResponse.json({ error: "Unable to load tax settings." }, { status: 500 });
  return NextResponse.json({ tax: data || { tax_country_code: "GB", registration_status: "not_registered", registration_id_last4: null, tax_behavior: "exclusive", vat_scheme: null, automatic_tax_enabled: false } });
}

export async function PATCH(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (context.membership.role !== "owner") return NextResponse.json({ error: "Only the business owner can change tax registration settings." }, { status: 403 });
  try {
    const body = await request.json() as { registrationStatus?: unknown; registrationIdLast4?: unknown; taxBehavior?: unknown; vatScheme?: unknown };
    const registrationStatus = body.registrationStatus;
    const taxBehavior = body.taxBehavior;
    const vatScheme = body.vatScheme === "" || body.vatScheme === null ? null : body.vatScheme;
    const last4 = typeof body.registrationIdLast4 === "string" ? body.registrationIdLast4.trim() : "";
    if (!["not_registered", "pending", "registered"].includes(String(registrationStatus))) return NextResponse.json({ error: "Choose a valid VAT registration status." }, { status: 400 });
    if (!["exclusive", "inclusive"].includes(String(taxBehavior))) return NextResponse.json({ error: "Choose whether your prices include or exclude VAT." }, { status: 400 });
    if (vatScheme !== null && !schemes.includes(String(vatScheme))) return NextResponse.json({ error: "Choose a valid VAT scheme or leave it blank." }, { status: 400 });
    if (last4 && !/^[A-Za-z0-9]{4}$/.test(last4)) return NextResponse.json({ error: "Enter only the final four characters of the VAT registration reference." }, { status: 400 });

    const { data, error } = await context.db.from("business_tax_settings").upsert({
      business_id: context.business.id, tax_country_code: "GB", registration_status: registrationStatus,
      registration_id_last4: last4 || null, tax_behavior: taxBehavior,
      vat_scheme: vatScheme, updated_at: new Date().toISOString()
    }, { onConflict: "business_id" }).select("tax_country_code,registration_status,registration_id_last4,tax_behavior,vat_scheme,automatic_tax_enabled").single();
    if (error) throw error;
    return NextResponse.json({
      tax: data,
      message: "VAT preferences saved. They are records only; QuickPay does not determine tax obligations, calculate VAT or submit returns."
    });
  } catch (error) {
    console.error("business_tax_settings_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not save tax settings." }, { status: 500 });
  }
}
