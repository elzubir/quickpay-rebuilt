import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";

export async function GET() {
  try {
    const { data, error } = await supabaseAdmin().rpc("quickpay_fundraise_summary");
    if (error) throw error;
    const summary = Array.isArray(data) ? data[0] : data;
    return NextResponse.json({
      raisedPence: Number(summary?.raised_pence || 0),
      supporters: Number(summary?.supporters || 0),
      goalPence: 1000000
    }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch (error) {
    console.error("fundraise_summary_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ raisedPence: 0, supporters: 0, goalPence: 1000000, unavailable: true }, { status: 503, headers: { "Cache-Control": "no-store, max-age=0" } });
  }
}
