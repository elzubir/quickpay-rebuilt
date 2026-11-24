import { NextResponse } from "next/server";
import { getBusinessContext, hasBusinessPermission } from "@/lib/business-auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!hasBusinessPermission(context, "qr.view")) {
    return NextResponse.json({ error: "You do not have permission to view QR analytics." }, { status: 403 });
  }

  const now = Date.now();
  const sevenDaysAgo = new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString();
  const thirtyDaysAgo = new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString();
  const [allTime, lastSevenDays, lastThirtyDays] = await Promise.all([
    context.db.from("qr_scans").select("id", { count: "exact", head: true }).eq("business_id", context.business.id),
    context.db.from("qr_scans").select("id", { count: "exact", head: true }).eq("business_id", context.business.id).gte("scanned_at", sevenDaysAgo),
    context.db.from("qr_scans").select("staff_id,scanned_at").eq("business_id", context.business.id)
      .gte("scanned_at", thirtyDaysAgo).order("scanned_at", { ascending: false }).limit(10000)
  ]);

  if (allTime.error || lastSevenDays.error || lastThirtyDays.error) {
    console.error("business_qr_analytics_error", allTime.error?.message || lastSevenDays.error?.message || lastThirtyDays.error?.message);
    return NextResponse.json({ error: "Unable to load QR scan analytics." }, { status: 500 });
  }

  const counts = new Map<string, number>();
  for (const scan of lastThirtyDays.data || []) {
    counts.set(scan.staff_id, (counts.get(scan.staff_id) || 0) + 1);
  }
  const staffIds = [...counts.keys()];
  const { data: staff, error: staffError } = staffIds.length
    ? await context.db.from("staff_profiles").select("id,display_name").eq("business_id", context.business.id).in("id", staffIds)
    : { data: [], error: null };
  if (staffError) {
    return NextResponse.json({ error: "Unable to load staff scan attribution." }, { status: 500 });
  }
  const names = new Map((staff || []).map(member => [member.id, member.display_name]));
  const byStaff = [...counts.entries()].map(([staffId, scans]) => ({
    staffId,
    displayName: names.get(staffId) || "Former staff member",
    scans
  })).sort((a, b) => b.scans - a.scans);

  return NextResponse.json({
    allTimeScans: allTime.count || 0,
    scans7d: lastSevenDays.count || 0,
    scans30d: (lastThirtyDays.data || []).length,
    capped: (lastThirtyDays.data || []).length === 10000,
    staff: byStaff
  }, { headers: { "Cache-Control": "private, no-store" } });
}
