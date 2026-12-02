import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const db = supabaseAdmin();
    const { data, error } = await db.from("quickpay_site_content").select("content").eq("content_key", "public_site").maybeSingle();
    if (error) throw error;
    const content = data?.content as Record<string, unknown> | null;\n    const icons = content?.iconSettings;
    return NextResponse.json({ icons: icons && typeof icons === "object" ? icons : { globals: {}, placements: {}, custom: [] } }, {
      headers: { "Cache-Control": "no-store, max-age=0" }
    });
  } catch {
    return NextResponse.json({ icons: { globals: {}, placements: {}, custom: [] } }, { headers: { "Cache-Control": "no-store" } });
  }
}
