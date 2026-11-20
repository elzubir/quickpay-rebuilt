import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { checkPublicRateLimit } from "@/lib/public-rate-limit";

export const runtime = "nodejs";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) {
    return NextResponse.json({ error: "This menu could not be found." }, { status: 404 });
  }
  try {
    const db = supabaseAdmin();
    if (!await checkPublicRateLimit(db, request, "public_menu", 90, 60)) {
      return NextResponse.json({ error: "Too many requests. Please try again shortly." }, { status: 429 });
    }
    const { data: business, error: businessError } = await db.from("businesses")
      .select("id,name,slug,industry,logo_url,brand_primary_color,brand_accent_color,support_email")
      .eq("slug", slug).neq("status", "suspended").maybeSingle();
    if (businessError || !business) return NextResponse.json({ error: "This menu is not available." }, { status: 404 });
    const { data: items, error: itemError } = await db.from("business_products")
      .select("id,name,description,category,price_pence,currency,active")
      .eq("business_id", business.id).eq("active", true)
      .order("category", { ascending: true, nullsFirst: false })
      .order("name", { ascending: true }).limit(150);
    if (itemError) throw itemError;
    return NextResponse.json({ business, items: items || [] }, { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120" } });
  } catch {
    return NextResponse.json({ error: "This menu is temporarily unavailable." }, { status: 503 });
  }
}
