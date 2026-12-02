import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const defaultIcons = { globals: { workspace: { type:"custom", value:"quickpay-workspace" }, protected: { type:"custom", value:"quickpay-protected" }, verified: { type:"custom", value:"quickpay-verified" } }, placements: {}, custom: [ { id:"quickpay-workspace", name:"Workspace", url:"/icons/quickpay-workspace.svg" }, { id:"quickpay-protected", name:"Protected", url:"/icons/quickpay-protected.svg" }, { id:"quickpay-verified", name:"Verified", url:"/icons/quickpay-verified.svg" } ] };
export async function GET() {
  try {
    const db = supabaseAdmin();
    const { data, error } = await db.from("quickpay_site_content").select("content").eq("content_key", "public_site").maybeSingle();
    if (error) throw error;
    const content = data?.content as Record<string, unknown> | null;
    const icons = content?.iconSettings;
    return NextResponse.json({ icons: icons && typeof icons === "object" ? icons : defaultIcons }, {
      headers: { "Cache-Control": "no-store, max-age=0" }
    });
  } catch {
    return NextResponse.json({ icons: defaultIcons }, { headers: { "Cache-Control": "no-store" } });
  }
}
