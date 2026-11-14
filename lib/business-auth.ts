import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";

export async function getBusinessUser(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\\s+/i, "");
  if (!token) {
    return { error: NextResponse.json({ error: "Sign in to your business account." }, { status: 401 }) } as const;
  }

  try {
    const db = supabaseAdmin();
    const { data, error } = await db.auth.getUser(token);
    if (error || !data.user) {
      return { error: NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401 }) } as const;
    }
    if (!data.user.email_confirmed_at) {
      return { error: NextResponse.json({ error: "Confirm your email address before creating or managing a business." }, { status: 403 }) } as const;
    }
    return { db, user: data.user } as const;
  } catch {
    return { error: NextResponse.json({ error: "Business services are temporarily unavailable." }, { status: 503 }) } as const;
  }
}

export async function getBusinessContext(request: Request) {
  const auth = await getBusinessUser(request);
  if ("error" in auth) return auth;

  const requestedBusinessId = request.headers.get("x-business-id")?.trim();
  let query = auth.db
    .from("business_members")
    .select("business_id,role,active")
    .eq("user_id", auth.user.id)
    .eq("active", true);

  if (requestedBusinessId) query = query.eq("business_id", requestedBusinessId);
  const { data: memberships, error } = await query.limit(2);
  if (error) {
    return { error: NextResponse.json({ error: "Could not verify your business access." }, { status: 500 }) } as const;
  }
  if (!memberships?.length) {
    return { error: NextResponse.json({ error: "You do not have access to this business." }, { status: 403 }) } as const;
  }
  if (!requestedBusinessId && memberships.length > 1) {
    return { error: NextResponse.json({ error: "Choose a business before continuing.", requiresBusinessSelection: true }, { status: 409 }) } as const;
  }

  const membership = memberships[0];
  const { data: business, error: businessError } = await auth.db
    .from("businesses")
    .select("id,name,slug,status,logo_url,brand_primary_color,brand_accent_color,support_email,support_phone,country_code,currency")
    .eq("id", membership.business_id)
    .maybeSingle();
  if (businessError || !business) {
    return { error: NextResponse.json({ error: "Business workspace not found." }, { status: 404 }) } as const;
  }

  return { db: auth.db, user: auth.user, membership, business } as const;
}
