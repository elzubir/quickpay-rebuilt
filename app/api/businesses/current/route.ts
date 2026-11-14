import { NextResponse } from "next/server";
import { getBusinessContext } from "@/lib/business-auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const context = await getBusinessContext(request);
  if ("error" in context) return context.error;

  const [taxResult, providerResult, staffResult, qrResult, paymentResult, locationResult] = await Promise.all([
    context.db.from("business_tax_settings").select("tax_country_code,registration_status,registration_id_last4,tax_behavior,automatic_tax_enabled").eq("business_id", context.business.id).maybeSingle(),
    context.db.from("business_provider_accounts").select("provider,connection_status,details_submitted,charges_enabled,payouts_enabled,tax_enabled,livemode").eq("business_id", context.business.id),
    context.db.from("staff_profiles").select("id", { count: "exact", head: true }).eq("business_id", context.business.id).eq("role", "staff").eq("active", true),
    context.db.from("staff_qr_codes").select("id", { count: "exact", head: true }).eq("business_id", context.business.id).eq("active", true),
    context.db.from("payment_transactions").select("id", { count: "exact", head: true }).eq("business_id", context.business.id),
    context.db.from("business_locations").select("id,name,city,postcode,is_default,active").eq("business_id", context.business.id).eq("active", true).order("created_at", { ascending: true })
  ]);

  const failed = [taxResult.error, providerResult.error, staffResult.error, qrResult.error, paymentResult.error, locationResult.error].some(Boolean);
  if (failed) return NextResponse.json({ error: "Unable to load the business overview. Check that the latest QuickPay database migration is applied." }, { status: 500 });

  return NextResponse.json({
    business: context.business,
    role: context.membership.role,
    tax: taxResult.data || { tax_country_code: "GB", registration_status: "not_registered", tax_behavior: "exclusive", automatic_tax_enabled: false },
    providers: providerResult.data || [],
    metrics: {
      activeStaff: staffResult.count || 0,
      activeQrCodes: qrResult.count || 0,
      transactions: paymentResult.count || 0,
      locations: locationResult.data || []
    }
  });
}

export async function PATCH(request: Request) {
  const context = await getBusinessContext(request);
  if ("error" in context) return context.error;
  if (!["owner", "admin"].includes(context.membership.role)) {
    return NextResponse.json({ error: "Only a business owner or administrator can change business details." }, { status: 403 });
  }

  try {
    const body = await request.json() as Record<string, unknown>;
    const update: Record<string, string | null> = {};
    if (typeof body.name === "string") {
      const name = body.name.trim().replace(/\\s+/g, " ");
      if (name.length < 2 || name.length > 120) return NextResponse.json({ error: "Business name must be between 2 and 120 characters." }, { status: 400 });
      update.name = name;
    }
    if (typeof body.logoUrl === "string" || body.logoUrl === null) {
      const value = body.logoUrl === null ? null : body.logoUrl.trim();
      if (value && (!value.startsWith("https://") || value.length > 1000)) return NextResponse.json({ error: "Logo must be a secure HTTPS image URL." }, { status: 400 });
      update.logo_url = value;
    }
    if (typeof body.primaryColor === "string") {
      if (!/^#[0-9a-fA-F]{6}$/.test(body.primaryColor)) return NextResponse.json({ error: "Enter a valid primary colour." }, { status: 400 });
      update.brand_primary_color = body.primaryColor;
    }
    if (typeof body.accentColor === "string") {
      if (!/^#[0-9a-fA-F]{6}$/.test(body.accentColor)) return NextResponse.json({ error: "Enter a valid accent colour." }, { status: 400 });
      update.brand_accent_color = body.accentColor;
    }
    if (typeof body.supportEmail === "string") {
      const email = body.supportEmail.trim().toLowerCase();
      if (email && !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) return NextResponse.json({ error: "Enter a valid support email address." }, { status: 400 });
      update.support_email = email || null;
    }
    if (typeof body.supportPhone === "string") update.support_phone = body.supportPhone.trim().slice(0, 40) || null;

    if (!Object.keys(update).length) return NextResponse.json({ error: "There are no valid business details to update." }, { status: 400 });
    update.updated_at = new Date().toISOString();
    const { data, error } = await context.db.from("businesses").update(update).eq("id", context.business.id)
      .select("id,name,slug,status,logo_url,brand_primary_color,brand_accent_color,support_email,support_phone,country_code,currency").single();
    if (error) throw error;
    return NextResponse.json({ business: data });
  } catch {
    return NextResponse.json({ error: "Could not save business details." }, { status: 500 });
  }
}
