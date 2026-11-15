import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/staff-auth";

export const runtime = "nodejs";

type SummaryPayload = {
  metrics: {
    paidCount: number;
    paidTotalPence: number;
    todayTotalPence: number;
    refundedPence: number;
    customerCount: number;
  };
  scanCount: number;
  staffPerformance: {
    id: string;
    email: string | null;
    display_name: string;
    role: string;
    active: boolean;
    paidCount: number;
    netPence: number;
    scanCount: number;
  }[];
  transactions: {
    id: string;
    amountPence: number;
    refundedPence: number;
    status: string;
    reference: string | null;
    customerEmail: string | null;
    paidAt: string | null;
  }[];
};

export async function GET(request: Request) {
  const context = await getStaffContext(request);
  if ("error" in context) return context.error;

  const { db, profile } = context;
  const { data, error } = await db.rpc("quickpay_staff_dashboard_summary", {
    p_business_id: profile.business_id,
    p_staff_id: profile.role === "owner" ? null : profile.id,
    p_include_staff: profile.role === "owner"
  });

  if (error || !data) {
    console.error("staff_summary_query_error", error?.message || "empty response");
    return NextResponse.json({
      error: "Unable to load complete dashboard metrics. Apply the latest Supabase migrations and try again."
    }, { status: 500 });
  }

  const summary = data as SummaryPayload;
  return NextResponse.json({
    profile: {
      id: profile.id,
      username: profile.username,
      email: profile.email || context.user.email,
      display_name: profile.display_name,
      role: profile.role
    },
    metrics: {
      paidCount: Number(summary.metrics?.paidCount || 0),
      paidTotalPence: Number(summary.metrics?.paidTotalPence || 0),
      todayTotalPence: Number(summary.metrics?.todayTotalPence || 0),
      refundedPence: Number(summary.metrics?.refundedPence || 0),
      scanCount: Number(summary.scanCount || 0),
      customerCount: Number(summary.metrics?.customerCount || 0)
    },
    staffPerformance: summary.staffPerformance || [],
    transactions: summary.transactions || []
  });
}
