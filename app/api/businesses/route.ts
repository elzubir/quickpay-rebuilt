import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getBusinessUser } from "@/lib/business-auth";

export const runtime = "nodejs";
const businessTypes = ["sole_trader", "limited_company", "partnership", "llp", "charity", "other"];
function clean(value: unknown, max = 160) {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, max) : "";
}
function slugPart(value: string) {
  return value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "business";
}
function validEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export async function GET(request: Request) {
  const auth = await getBusinessUser(request);
  if ("error" in auth) return auth.error;
  const { data: memberships, error: membershipError } = await auth.db.from("business_members")
    .select("business_id,role,active").eq("user_id", auth.user.id).eq("active", true)
    .order("created_at", { ascending: true });
  if (membershipError) return NextResponse.json({ error: "Unable to load your business workspaces." }, { status: 500 });
  const ids = (memberships || []).map(item => item.business_id);
  if (!ids.length) return NextResponse.json({ businesses: [] });
  const { data: businesses, error } = await auth.db.from("businesses")
    .select("id,name,slug,status,logo_url,brand_primary_color,brand_accent_color,country_code,currency")
    .in("id", ids).order("created_at", { ascending: true });
  if (error) return NextResponse.json({ error: "Unable to load your business workspaces." }, { status: 500 });
  const roleById = new Map((memberships || []).map(item => [item.business_id, item.role]));
  return NextResponse.json({ businesses: (businesses || []).map(item => ({ ...item, role: roleById.get(item.id) || "manager" })) });
}

export async function POST(request: Request) {
  const auth = await getBusinessUser(request);
  if ("error" in auth) return auth.error;
  try {
    const body = await request.json() as Record<string, unknown>;
    const name = clean(body.name, 120);
    const legalName = clean(body.legalName, 160);
    const businessType = clean(body.businessType, 40);
    const industry = clean(body.industry, 80);
    const companyNumber = clean(body.companyNumber, 32);
    const supportEmail = clean(body.supportEmail, 254).toLowerCase();
    const supportPhone = clean(body.supportPhone, 40);
    const websiteUrl = clean(body.websiteUrl, 500);
    const addressLine1 = clean(body.addressLine1, 160);
    const addressLine2 = clean(body.addressLine2, 160);
    const city = clean(body.city, 100);
    const postcode = clean(body.postcode, 24);

    if (name.length < 2) return NextResponse.json({ error: "Trading name must be between 2 and 120 characters." }, { status: 400 });
    if (legalName.length < 2) return NextResponse.json({ error: "Enter the legal name registered for this business." }, { status: 400 });
    if (!businessTypes.includes(businessType)) return NextResponse.json({ error: "Choose a valid business structure." }, { status: 400 });
    if (industry.length < 2) return NextResponse.json({ error: "Choose the industry that best describes the business." }, { status: 400 });
    if (!validEmail(supportEmail)) return NextResponse.json({ error: "Enter a valid customer contact email address." }, { status: 400 });
    if (websiteUrl) {
      try { if (new URL(websiteUrl).protocol !== "https:") throw new Error(); }
      catch { return NextResponse.json({ error: "Enter a valid secure website address beginning with https://." }, { status: 400 }); }
    }

    const slug = `${slugPart(name)}-${randomBytes(3).toString("hex")}`;
    const { data: business, error: businessError } = await auth.db.from("businesses").insert({
      owner_user_id: auth.user.id, name, legal_name: legalName, business_type: businessType,
      industry, company_number: companyNumber || null, website_url: websiteUrl || null,
      support_email: supportEmail, support_phone: supportPhone || null,
      slug, status: "setup", country_code: "GB", currency: "GBP"
    }).select("id,name,legal_name,business_type,industry,website_url,company_number,slug,status,brand_primary_color,brand_accent_color,support_email,support_phone,country_code,currency").single();
    if (businessError || !business) throw businessError || new Error("Business could not be created.");

    const { error: memberError } = await auth.db.from("business_members").insert({
      business_id: business.id, user_id: auth.user.id, role: "owner", active: true
    });
    if (memberError) {
      await auth.db.from("businesses").delete().eq("id", business.id);
      throw memberError;
    }
    const [taxResult, locationResult] = await Promise.all([
      auth.db.from("business_tax_settings").insert({ business_id: business.id, tax_country_code: "GB" }),
      auth.db.from("business_locations").insert({
        business_id: business.id, name: "Main location", address_line_1: addressLine1 || null,
        address_line_2: addressLine2 || null, city: city || null, postcode: postcode || null,
        country_code: "GB", is_default: true
      })
    ]);
    if (taxResult.error || locationResult.error) {
      await auth.db.from("businesses").delete().eq("id", business.id);
      throw taxResult.error || locationResult.error;
    }
    return NextResponse.json({ business: { ...business, role: "owner" } }, { status: 201 });
  } catch (error) {
    console.error("business_create_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not create the business workspace. Please check the details and try again." }, { status: 500 });
  }
}


function hasRecentAuthentication(request: Request) {
  const authorization = request.headers.get("authorization")?.trim() ?? "";
  const token = authorization.toLowerCase().startsWith("bearer ") ? authorization.slice(7).trim() : "";
  if (!token) return false;
  try {
    const payloadSegment = token.split(".")[1];
    if (!payloadSegment) return false;
    const payload = JSON.parse(Buffer.from(payloadSegment, "base64url").toString("utf8")) as { auth_time?: unknown };
    const authTime = Number(payload.auth_time);
    const ageSeconds = Date.now() / 1000 - authTime;
    return Number.isFinite(authTime) && ageSeconds >= 0 && ageSeconds <= 10 * 60;
  } catch {
    return false;
  }
}

export async function DELETE(request: Request) {
  const auth = await getBusinessUser(request);
  if ("error" in auth) return auth.error;
  if (!hasRecentAuthentication(request)) {
    return NextResponse.json({ error: "For security, re-enter your password before deleting a business.", code: "reauth_required" }, { status: 403 });
  }

  try {
    const body = await request.json() as { businessId?: unknown; confirmationName?: unknown; confirmationPhrase?: unknown };
    const businessId = typeof body.businessId === "string" ? body.businessId.trim() : "";
    const confirmationName = typeof body.confirmationName === "string" ? body.confirmationName.trim() : "";
    const confirmationPhrase = typeof body.confirmationPhrase === "string" ? body.confirmationPhrase.trim() : "";
    if (!businessId || confirmationPhrase !== "DELETE BUSINESS") {
      return NextResponse.json({ error: "Enter the business name and DELETE BUSINESS to continue." }, { status: 400 });
    }

    const { data: business, error: businessError } = await auth.db.from("businesses")
      .select("id,name,owner_user_id").eq("id", businessId).eq("owner_user_id", auth.user.id).maybeSingle();
    if (businessError) throw businessError;
    if (!business) return NextResponse.json({ error: "This business was not found under your owner account." }, { status: 404 });
    if (confirmationName !== business.name) {
      return NextResponse.json({ error: "The business name does not match. Copy it exactly as shown." }, { status: 400 });
    }

    const { data: membership, error: membershipError } = await auth.db.from("business_members")
      .select("id,role,active").eq("business_id", businessId).eq("user_id", auth.user.id).eq("active", true).maybeSingle();
    if (membershipError) throw membershipError;
    if (!membership || membership.role !== "owner") {
      return NextResponse.json({ error: "Only the active business owner can close this workspace." }, { status: 403 });
    }

    const [payments, provider, invoices, staff] = await Promise.all([
      auth.db.from("payment_transactions").select("id", { count: "exact", head: true }).eq("business_id", businessId),
      auth.db.from("business_provider_accounts").select("connection_status,provider_account_id,details_submitted,charges_enabled,payouts_enabled").eq("business_id", businessId),
      auth.db.from("business_invoices").select("id", { count: "exact", head: true }).eq("business_id", businessId).neq("status", "draft"),
      auth.db.from("staff_profiles").select("id").eq("business_id", businessId).eq("role", "staff")
    ]);
    if (payments.error || provider.error || invoices.error || staff.error) throw payments.error || provider.error || invoices.error || staff.error;

    const staffIds = (staff.data || []).map(item => item.id);
    let staffLinkedPaymentCount = 0;
    if (staffIds.length) {
      const staffPayments = await auth.db.from("payment_transactions")
        .select("id", { count: "exact", head: true }).in("staff_id", staffIds);
      if (staffPayments.error) throw staffPayments.error;
      staffLinkedPaymentCount = staffPayments.count || 0;
    }
    const { count: unassignedPaymentCount, error: unassignedPaymentError } = await auth.db.from("payment_transactions")
      .select("id", { count: "exact", head: true }).is("business_id", null);
    if (unassignedPaymentError) throw unassignedPaymentError;
    if ((payments.count || 0) > 0 || staffLinkedPaymentCount > 0 || (unassignedPaymentCount || 0) > 0) {
      return NextResponse.json({
        error: "This business or the legacy ledger has payment records that cannot be safely detached. QuickPay will preserve financial history and requires a managed closure review."
      }, { status: 409 });
    }
    if ((invoices.count || 0) > 0) {
      return NextResponse.json({ error: "This business has issued invoices. Resolve or retain those records before requesting closure." }, { status: 409 });
    }
    const hasProviderConnection = (provider.data || []).some(item =>
      item.connection_status !== "not_connected" || Boolean(item.provider_account_id) ||
      item.details_submitted || item.charges_enabled || item.payouts_enabled
    );
    if (hasProviderConnection) {
      return NextResponse.json({ error: "Disconnect and settle the payment-provider account through its provider first. QuickPay will not delete a connected merchant workspace." }, { status: 409 });
    }

    if (staffIds.length) {
      const { error: anonymiseError } = await auth.db.from("staff_profiles").update({
        active: false,
        removed_at: new Date().toISOString(),
        removed_by: auth.user.id,
        pin_hash: null,
        pin_digest: null,
        pin_updated_at: new Date().toISOString(),
        display_name: "Former staff member",
        email: null,
        phone: null,
        job_title: null,
        business_location_id: null,
        updated_at: new Date().toISOString()
      }).eq("business_id", businessId).eq("role", "staff");
      if (anonymiseError) throw anonymiseError;
    }

    const { error: scansError } = await auth.db.from("qr_scans").delete().eq("business_id", businessId);
    if (scansError) throw scansError;

    const { data: deleted, error: deleteError } = await auth.db.from("businesses")
      .delete().eq("id", businessId).eq("owner_user_id", auth.user.id).select("id").maybeSingle();
    if (deleteError) throw deleteError;
    if (!deleted) return NextResponse.json({ error: "The business could not be closed. Refresh and try again." }, { status: 409 });

    return NextResponse.json({ ok: true, message: "The business workspace has been closed and removed. No payment history was deleted." });
  } catch (error) {
    console.error("business_delete_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not close this business. No payment records have been intentionally removed." }, { status: 500 });
  }
}
