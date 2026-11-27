import { NextResponse } from "next/server";
import { getBusinessContext, hasBusinessPermission } from "@/lib/business-auth";
import { memberPaymentOrFilter } from "@/lib/payment-access.mjs";
import { getStripeConnectSecret, updateStripeConnectedAccountProfile } from "@/lib/stripe-connect";

export const runtime = "nodejs";
const businessTypes = ["sole_trader", "limited_company", "partnership", "llp", "charity", "other"];
function clean(value: unknown, max = 160) {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, max) : "";
}

export async function GET(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!hasBusinessPermission(context, "overview.view")) {
    return NextResponse.json({ error: "You do not have permission to view the business overview." }, { status: 403 });
  }

  const canViewBusinessSettings = hasBusinessPermission(context, "business.settings");
  const canViewTax = hasBusinessPermission(context, "tax.view");
  const canViewTeam = hasBusinessPermission(context, "team.view");
  const canViewQr = hasBusinessPermission(context, "qr.view");
  const canViewPayments = hasBusinessPermission(context, "payments.view") ||
    hasBusinessPermission(context, "payments.view_all");
  const canViewAllPayments = hasBusinessPermission(context, "payments.view_all");
  const canViewLocations = hasBusinessPermission(context, "locations.view");

  let memberLegacyStaffProfileId: string | null = null;
  if (!canViewAllPayments && (canViewPayments || canViewQr)) {
    const { data: memberProfile, error: memberProfileError } = await context.db
      .from("business_member_profiles")
      .select("legacy_staff_profile_id")
      .eq("business_id", context.business.id)
      .eq("membership_id", context.membership.id)
      .maybeSingle();
    if (memberProfileError) {
      return NextResponse.json({ error: "Unable to verify your business overview access." }, { status: 503 });
    }
    memberLegacyStaffProfileId = memberProfile?.legacy_staff_profile_id || null;
  }

  const emptyCount = () => Promise.resolve({ count: 0, error: null });
  let staffQuery = context.db.from("business_members")
    .select("id", { count: "exact", head: true })
    .eq("business_id", context.business.id).eq("active", true).neq("role", "owner");
  if (context.membership.role_system_key === "collector") {
    staffQuery = staffQuery.eq("id", context.membership.id);
  }

  let qrQuery = context.db.from("business_qr_codes")
    .select("id", { count: "exact", head: true })
    .eq("business_id", context.business.id).eq("active", true);
  if (!canViewAllPayments) qrQuery = qrQuery.eq("membership_id", context.membership.id);

  let paymentQuery = context.db.from("payment_transactions")
    .select("id", { count: "exact", head: true })
    .eq("business_id", context.business.id);
  if (!canViewAllPayments) {
    paymentQuery = paymentQuery.or(
      memberPaymentOrFilter(context.membership.id, memberLegacyStaffProfileId)
    );
  }

  const [taxResult, providerResult, staffResult, qrResult, paymentResult, locationResult] = await Promise.all([
    canViewTax
      ? context.db.from("business_tax_settings")
          .select("tax_country_code,registration_status,registration_id_last4,tax_behavior,vat_scheme,automatic_tax_enabled")
          .eq("business_id", context.business.id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    canViewBusinessSettings
      ? context.db.from("business_provider_accounts")
          .select("provider,connection_status,details_submitted,charges_enabled,payouts_enabled,tax_enabled,livemode")
          .eq("business_id", context.business.id)
      : Promise.resolve({ data: [], error: null }),
    canViewTeam ? staffQuery : emptyCount(),
    canViewQr ? qrQuery : emptyCount(),
    canViewPayments ? paymentQuery : emptyCount(),
    canViewLocations
      ? context.db.from("business_locations")
          .select("id,name,address_line_1,address_line_2,city,postcode,country_code,is_default,active")
          .eq("business_id", context.business.id).eq("active", true)
          .order("is_default", { ascending: false }).order("created_at", { ascending: true })
      : Promise.resolve({ data: [], error: null })
  ]);

  if ([taxResult.error, providerResult.error, staffResult.error, qrResult.error, paymentResult.error, locationResult.error].some(Boolean)) {
    return NextResponse.json({ error: "Unable to load the business overview. Check that the latest QuickPay database migrations are applied." }, { status: 500 });
  }

  const business = canViewBusinessSettings ? context.business : {
    ...context.business,
    legal_name: null,
    business_type: "other",
    industry: null,
    business_description: null,
    website_url: null,
    company_number: null,
    support_email: null,
    support_phone: null
  };

  return NextResponse.json({
    business,
    role: context.membership.role,
    roleName: context.membership.role_name,
    roleSystemKey: context.membership.role_system_key,
    permissions: context.membership.resolved_permissions,
    tax: canViewTax
      ? taxResult.data || { tax_country_code: "GB", registration_status: "not_registered", registration_id_last4: null, tax_behavior: "exclusive", vat_scheme: null, automatic_tax_enabled: false }
      : null,
    providers: canViewBusinessSettings ? providerResult.data || [] : [],
    metrics: {
      activeStaff: canViewTeam ? staffResult.count || 0 : null,
      activeQrCodes: canViewQr ? qrResult.count || 0 : null,
      transactions: canViewPayments ? paymentResult.count || 0 : null,
      locations: canViewLocations ? locationResult.data || [] : []
    }
  }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!hasBusinessPermission(context, "business.settings")) {
    return NextResponse.json({ error: "Only a business owner or administrator can change business details." }, { status: 403 });
  }
  try {
    const body = await request.json() as Record<string, unknown>;
    const update: Record<string, string | null> = {};
    if (typeof body.name === "string") {
      const value = clean(body.name, 120);
      if (value.length < 2) return NextResponse.json({ error: "Trading name must be at least 2 characters." }, { status: 400 });
      update.name = value;
    }
    if (typeof body.legalName === "string") {
      const value = clean(body.legalName, 160);
      if (value.length < 2) return NextResponse.json({ error: "Legal business name must be at least 2 characters." }, { status: 400 });
      update.legal_name = value;
    }
    if (typeof body.businessType === "string") {
      if (!businessTypes.includes(body.businessType)) return NextResponse.json({ error: "Choose a valid business structure." }, { status: 400 });
      update.business_type = body.businessType;
    }
    if (typeof body.industry === "string") {
      const value = clean(body.industry, 80);
      if (value.length < 2) return NextResponse.json({ error: "Enter the business industry." }, { status: 400 });
      update.industry = value;
    }
    if (typeof body.businessDescription === "string") {
      const value = body.businessDescription.trim().replace(/\\s+/g, " ").slice(0, 500);
      if (value.length < 20) return NextResponse.json({ error: "Business description must contain at least 20 characters." }, { status: 400 });
      update.business_description = value;
    }
    if (typeof body.companyNumber === "string" || body.companyNumber === null) update.company_number = clean(body.companyNumber, 32) || null;
    if (typeof body.websiteUrl === "string" || body.websiteUrl === null) {
      const value = clean(body.websiteUrl, 500);
      if (value) {
        try { if (new URL(value).protocol !== "https:") throw new Error(); }
        catch { return NextResponse.json({ error: "Website must be a valid HTTPS address." }, { status: 400 }); }
      }
      update.website_url = value || null;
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
      const value = clean(body.supportEmail, 254).toLowerCase();
      if (value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return NextResponse.json({ error: "Enter a valid support email address." }, { status: 400 });
      update.support_email = value || null;
    }
    if (typeof body.supportPhone === "string") update.support_phone = clean(body.supportPhone, 40) || null;

    const addressFields: Record<string, string | null> = {};
    const addressMap = { addressLine1: "address_line_1", addressLine2: "address_line_2", city: "city", postcode: "postcode" } as const;
    for (const [input, column] of Object.entries(addressMap)) {
      if (typeof body[input] === "string" || body[input] === null) addressFields[column] = clean(body[input], column === "postcode" ? 24 : 160) || null;
    }
    if (!Object.keys(update).length && !Object.keys(addressFields).length) {
      return NextResponse.json({ error: "There are no valid business details to update." }, { status: 400 });
    }
    if (Object.keys(update).length) {
      update.updated_at = new Date().toISOString();
      const { error } = await context.db.from("businesses").update(update).eq("id", context.business.id);
      if (error) throw error;
    }
    if (Object.keys(addressFields).length) {
      const { data: location, error: lookupError } = await context.db.from("business_locations").select("id")
        .eq("business_id", context.business.id).eq("is_default", true).maybeSingle();
      if (lookupError) throw lookupError;
      if (location) {
        const { error } = await context.db.from("business_locations").update({ ...addressFields, updated_at: new Date().toISOString() })
          .eq("id", location.id).eq("business_id", context.business.id);
        if (error) throw error;
      } else {
        const { error } = await context.db.from("business_locations").insert({
          business_id: context.business.id, name: "Main location", country_code: "GB", is_default: true, ...addressFields
        });
        if (error) throw error;
      }
    }
    const { data, error } = await context.db.from("businesses")
      .select("id,name,legal_name,business_type,industry,business_description,website_url,company_number,slug,status,logo_url,brand_primary_color,brand_accent_color,support_email,support_phone,country_code,currency")
      .eq("id", context.business.id).single();
    if (error) throw error;

    // Keep the connected Stripe profile aligned with QuickPay. This only updates
    // the non-sensitive business profile fields; verification and bank details
    // remain under Stripe-hosted onboarding and account management.
    let stripeProfileSync: "synced" | "pending" | "not_connected" = "not_connected";
    const { data: providerAccount, error: providerLookupError } = await context.db
      .from("business_provider_accounts")
      .select("provider_account_id,account_api_version")
      .eq("business_id", context.business.id).eq("provider", "stripe").maybeSingle();
    if (providerLookupError) throw providerLookupError;
    if (providerAccount?.provider_account_id && providerAccount.account_api_version === "v2") {
      try {
        const secret = getStripeConnectSecret();
        await updateStripeConnectedAccountProfile(secret, providerAccount.provider_account_id, {
          businessName: data.name,
          businessDescription: data.business_description || "",
          websiteUrl: data.website_url
        });
        stripeProfileSync = "synced";
      } catch (syncError) {
        stripeProfileSync = "pending";
        console.error("quickpay_stripe_profile_sync_pending", syncError instanceof Error ? syncError.message : "unknown");
      }
    }
    return NextResponse.json({ business: data, stripeProfileSync });
  } catch (error) {
    console.error("business_profile_update_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not save business details. Please try again." }, { status: 500 });
  }
}
