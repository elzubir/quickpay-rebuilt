import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/staff-auth";

export const runtime = "nodejs";

export async function GET(request: Request, { params }: { params: Promise<{ staffId: string }> }) {
  const ctx = await getStaffContext(request);
  if ("error" in ctx) return ctx.error;
  if (ctx.profile.role !== "owner") {
    return NextResponse.json({ error: "Only the owner can view staff account details." }, { status: 403 });
  }

  try {
    const { staffId } = await params;
    if (!staffId || staffId === ctx.profile.id) {
      return NextResponse.json({ error: "Choose a staff account." }, { status: 400 });
    }

    let staffQuery = ctx.db.from("staff_profiles").select("id,username,email,display_name,role,active,created_at").eq("id", staffId).eq("role", "staff");
    let transactionQuery = ctx.db.from("payment_transactions").select("id,amount_pence,refunded_pence,status,reference,customer_email,paid_at,created_at").eq("staff_id", staffId);
    let scanQuery = ctx.db.from("qr_scans").select("id", { count: "exact", head: true }).eq("staff_id", staffId);
    if (ctx.profile.business_id) {
      staffQuery = staffQuery.eq("business_id", ctx.profile.business_id);
      transactionQuery = transactionQuery.eq("business_id", ctx.profile.business_id);
      scanQuery = scanQuery.eq("business_id", ctx.profile.business_id);
    } else {
      staffQuery = staffQuery.is("business_id", null);
      transactionQuery = transactionQuery.is("business_id", null);
      scanQuery = scanQuery.is("business_id", null);
    }
    const summaryQuery = ctx.db.rpc("quickpay_staff_dashboard_summary", {
      p_business_id: ctx.profile.business_id,
      p_staff_id: staffId,
      p_include_staff: false
    });
    const [{ data: staff, error: staffError }, { data: transactions, error: txError }, { count: scanCount, error: scanError }, { data: summaryData, error: summaryError }] = await Promise.all([
      staffQuery.maybeSingle(),
      transactionQuery.order("created_at", { ascending: false }).limit(100),
      scanQuery,
      summaryQuery
    ]);

    if (staffError || txError || scanError || summaryError) {
      throw staffError || txError || scanError || summaryError;
    }
    if (!staff) return NextResponse.json({ error: "Staff account not found." }, { status: 404 });

    const rows = transactions || [];
    const customers = [...new Set(rows.map(t => t.customer_email?.trim().toLowerCase()).filter((email): email is string => Boolean(email)))];
    const summary = summaryData as {
      metrics?: { paidCount?: number; paidTotalPence?: number; customerCount?: number };
    } | null;

    return NextResponse.json({
      staff: {
        ...staff,
        scanCount: scanCount || 0,
        paidCount: Number(summary?.metrics?.paidCount || 0),
        netPence: Number(summary?.metrics?.paidTotalPence || 0),
        customerCount: Number(summary?.metrics?.customerCount || 0)
      },
      customers,
      transactions: rows.map(t => ({
        id: t.id, amountPence: Number(t.amount_pence || 0), refundedPence: Number(t.refunded_pence || 0),
        status: t.status, reference: t.reference, customerEmail: t.customer_email, paidAt: t.paid_at, createdAt: t.created_at
      }))
    });
  } catch (error) {
    console.error("owner_staff_details_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Unable to load this staff member's details." }, { status: 500 });
  }
}
