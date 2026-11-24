import { NextResponse } from "next/server";
import { getBusinessContext, hasBusinessPermission } from "@/lib/business-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ranges = new Set(["7d", "30d", "90d", "365d", "all"]);

export async function GET(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!hasBusinessPermission(context, "reports.view")) {
    return NextResponse.json({ error: "You do not have permission to view business reports." }, { status: 403 });
  }

  const range = new URL(request.url).searchParams.get("range") || "30d";
  if (!ranges.has(range)) {
    return NextResponse.json({ error: "Choose a valid reporting period." }, { status: 400 });
  }

  const now = new Date();
  const start = range === "all"
    ? new Date("2020-01-01T00:00:00.000Z")
    : new Date(now.getTime() - Number(range.slice(0, -1)) * 24 * 60 * 60 * 1000);
  const viewAllPayments = hasBusinessPermission(context, "payments.view_all");

  const { data, error } = await context.db.rpc("quickpay_business_reporting", {
    p_business_id: context.business.id,
    p_start: start.toISOString(),
    p_end: now.toISOString(),
    p_membership_id: viewAllPayments ? null : context.membership.id
  });
  if (error) {
    console.error("business_reporting_load_error", error.message);
    return NextResponse.json({ error: "Unable to load reports. Check that the reporting migration has been applied." }, { status: 500 });
  }

  return NextResponse.json({
    range,
    scope: viewAllPayments ? "business" : "membership",
    report: data
  }, { headers: { "Cache-Control": "private, no-store" } });
}
