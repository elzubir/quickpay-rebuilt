import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
export const runtime = "nodejs";
export async function GET() {
  try {
    const { data, error } = await supabaseAdmin().from("fundraising_contributions").select("amount_pence, refunded_pence, status");
    if (error) throw error;
    const rows = data || [];
    const raisedPence = rows.reduce((total, row) => total + Math.max(0, Number(row.amount_pence || 0) - Number(row.refunded_pence || 0)), 0);
    const supporters = rows.filter(row => row.status === "paid" || row.status === "partially_refunded").length;
    return NextResponse.json({ raisedPence, supporters, goalPence: 1000000 }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch (error) {
    console.error("fundraise_summary_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ raisedPence: 0, supporters: 0, goalPence: 1000000, unavailable: true }, { status: 200, headers: { "Cache-Control": "no-store, max-age=0" } });
  }
}