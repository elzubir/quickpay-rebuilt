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
    const [{ data: staff, error: staffError }, { data: transactions, error: txError }, { count: scanCount, error: scanError }] = await Promise.all([
      staffQuery.maybeSingle(),
      transactionQuery.order("created_at", { ascending: false }).limit(100),
      scanQuery
    ]);

    if (staffError || txError || scanError) throw staffError || txError || scanError;
    if (!staff) return NextResponse.json({ error: "Staff account not found." }, { status: 404 });

    const rows = transactions || [];
    const paid = rows.filter(t => ["paid", "partially_refunded", "refunded"].includes(t.status));
    const netPence = (t: { amount_pence: number; refunded_pence: number | null }) =>
      Math.max(0, Number(t.amount_pence || 0) - Number(t.refunded_pence || 0));
    const customers = [...new Set(rows.map(t => t.customer_email?.trim().toLowerCase()).filter((email): email is string => Boolean(email)))];

    return NextResponse.json({
      staff: { ...staff, scanCount: scanCount || 0, paidCount: paid.length, netPence: paid.reduce((sum, t) => sum + netPence(t), 0), customerCount: customers.length },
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
