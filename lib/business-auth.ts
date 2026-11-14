import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";

type BusinessUserResult =
  | { ok: true; db: ReturnType<typeof supabaseAdmin>; user: NonNullable<Awaited<ReturnType<ReturnType<typeof supabaseAdmin>["auth"]["getUser"]>>["data"]["user"]> }
  | { ok: false; error: NextResponse };

type BusinessContextResult =
  | { ok: false; error: NextResponse }
  | {
      ok: true;
      db: ReturnType<typeof supabaseAdmin>;
      user: NonNullable<Awaited<ReturnType<ReturnType<typeof supabaseAdmin>["auth"]["getUser"]>>["data"]["user"]>;
      membership: { business_id: string; role: string; active: boolean };
      business: {
        id: string; name: string; legal_name: string | null; business_type: string; industry: string | null;
        website_url: string | null; company_number: string | null; slug: string; status: string;
        logo_url: string | null; brand_primary_color: string; brand_accent_color: string;
        support_email: string | null; support_phone: string | null; country_code: string; currency: string;
      };
    };

export async function getBusinessUser(request: Request): Promise<BusinessUserResult> {
  const authorization = request.headers.get("authorization")?.trim() ?? "";
  const token = authorization.slice(0, 7).toLowerCase() === "bearer " ? authorization.slice(7).trim() : "";
  if (!token) {
    return { ok: false, error: NextResponse.json({ error: "Sign in to your business account." }, { status: 401 }) };
  }

  try {
    const db = supabaseAdmin();
    const { data, error } = await db.auth.getUser(token);
    if (error || !data.user) {
      return { ok: false, error: NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401 }) };
    }
    if (!data.user.email_confirmed_at) {
      return { ok: false, error: NextResponse.json({ error: "Confirm your email address before creating or managing a business." }, { status: 403 }) };
    }
    return { ok: true, db, user: data.user };
  } catch {
    return { ok: false, error: NextResponse.json({ error: "Business services are temporarily unavailable." }, { status: 503 }) };
  }
}

export async function getBusinessContext(request: Request): Promise<BusinessContextResult> {
  const auth = await getBusinessUser(request);
  if (!auth.ok) return { ok: false, error: auth.error };

  const requestedBusinessId = request.headers.get("x-business-id")?.trim();
  let query = auth.db
    .from("business_members")
    .select("business_id,role,active")
    .eq("user_id", auth.user.id)
    .eq("active", true);

  if (requestedBusinessId) query = query.eq("business_id", requestedBusinessId);
  const { data: memberships, error } = await query.limit(2);
  if (error) {
    return { ok: false, error: NextResponse.json({ error: "Could not verify your business access." }, { status: 500 }) };
  }
  if (!memberships?.length) {
    return { ok: false, error: NextResponse.json({ error: "You do not have access to this business." }, { status: 403 }) };
  }
  if (!requestedBusinessId && memberships.length > 1) {
    return { ok: false, error: NextResponse.json({ error: "Choose a business before continuing.", requiresBusinessSelection: true }, { status: 409 }) };
  }

  const membership = memberships[0];
  const { data: business, error: businessError } = await auth.db
    .from("businesses")
    .select("id,name,legal_name,business_type,industry,website_url,company_number,slug,status,logo_url,brand_primary_color,brand_accent_color,support_email,support_phone,country_code,currency")
    .eq("id", membership.business_id)
    .maybeSingle();
  if (businessError || !business) {
    return { ok: false, error: NextResponse.json({ error: "Business workspace not found." }, { status: 404 }) };
  }

  return { ok: true, db: auth.db, user: auth.user, membership, business };
}
