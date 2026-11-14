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
