import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getBusinessUser } from "@/lib/business-auth";

export const runtime = "nodejs";

function slugPart(value: string) {
  return value.toLowerCase().normalize("NFKD").replace(/[\\u0300-\\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "business";
}

export async function GET(request: Request) {
  const auth = await getBusinessUser(request);
  if ("error" in auth) return auth.error;

  const { data: memberships, error: membershipError } = await auth.db
    .from("business_members")
    .select("business_id,role,active")
    .eq("user_id", auth.user.id)
    .eq("active", true)
    .order("created_at", { ascending: true });
  if (membershipError) return NextResponse.json({ error: "Unable to load your business workspaces." }, { status: 500 });

  const ids = (memberships || []).map((item) => item.business_id);
  if (!ids.length) return NextResponse.json({ businesses: [] });

  const { data: businesses, error } = await auth.db
    .from("businesses")
    .select("id,name,slug,status,logo_url,brand_primary_color,brand_accent_color,country_code,currency")
    .in("id", ids)
    .order("created_at", { ascending: true });
  if (error) return NextResponse.json({ error: "Unable to load your business workspaces." }, { status: 500 });

  const roleById = new Map((memberships || []).map((item) => [item.business_id, item.role]));
  return NextResponse.json({
    businesses: (businesses || []).map((business) => ({ ...business, role: roleById.get(business.id) || "manager" }))
  });
}

export async function POST(request: Request) {
  const auth = await getBusinessUser(request);
  if ("error" in auth) return auth.error;

  try {
    const body = await request.json() as { name?: unknown };
    const name = typeof body.name === "string" ? body.name.trim().replace(/\\s+/g, " ") : "";
    if (name.length < 2 || name.length > 120) {
      return NextResponse.json({ error: "Business name must be between 2 and 120 characters." }, { status: 400 });
    }

    const slug = `${slugPart(name)}-${randomBytes(3).toString("hex")}`;
    const { data: business, error: businessError } = await auth.db
      .from("businesses")
      .insert({
        owner_user_id: auth.user.id,
        name,
        slug,
        status: "setup",
        country_code: "GB",
        currency: "GBP"
      })
      .select("id,name,slug,status,brand_primary_color,brand_accent_color,country_code,currency")
      .single();
    if (businessError || !business) throw businessError || new Error("Business could not be created.");

    const { error: memberError } = await auth.db.from("business_members").insert({
      business_id: business.id,
      user_id: auth.user.id,
      role: "owner",
      active: true
    });
    if (memberError) {
      await auth.db.from("businesses").delete().eq("id", business.id);
      throw memberError;
    }

    const [taxResult, locationResult] = await Promise.all([
      auth.db.from("business_tax_settings").insert({ business_id: business.id, tax_country_code: "GB" }),
      auth.db.from("business_locations").insert({ business_id: business.id, name: "Main location", country_code: "GB", is_default: true })
    ]);
    if (taxResult.error || locationResult.error) {
      await auth.db.from("businesses").delete().eq("id", business.id);
      throw taxResult.error || locationResult.error;
    }

    return NextResponse.json({ business: { ...business, role: "owner" } }, { status: 201 });
  } catch (error) {
    console.error("business_create_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not create the business workspace. Please try again." }, { status: 500 });
  }
}
