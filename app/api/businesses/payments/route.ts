import { NextResponse } from "next/server";
import { getBusinessContext, hasBusinessPermission } from "@/lib/business-auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!hasBusinessPermission(context, "payments.view")) return NextResponse.json({ error: "You do not have permission to view payments." }, { status: 403 });
  const url = new URL(request.url);
  const page = Math.max(1, Math.floor(Number(url.searchParams.get("page")) || 1));
  const pageSize = Math.max(1, Math.min(100, Math.floor(Number(url.searchParams.get("pageSize")) || 100)));
  const from = (page - 1) * pageSize;
  let paymentQuery = context.db.from("payment_transactions")
    .select("id,stripe_session_id,stripe_payment_intent_id,amount_pence,subtotal_pence,tax_amount_pence,total_amount_pence,refunded_pence,currency,status,reference,staff_id,customer_email,paid_at,created_at", { count: "exact" })
    .eq("business_id", context.business.id);
  if (context.membership.role === "collector") paymentQuery = paymentQuery.eq("staff_id", context.user.id);
  const { data: rows, error, count } = await paymentQuery.order("created_at", { ascending: false }).range(from, from + pageSize - 1);
  if (error) return NextResponse.json({ error: "Unable to load business payments." }, { status: 500 });

  const staffIds = [...new Set((rows || []).map(row => row.staff_id).filter((id): id is string => Boolean(id)))];
  const { data: staffRows, error: staffError } = staffIds.length
    ? await context.db.from("staff_profiles").select("id,display_name").eq("business_id", context.business.id).in("id", staffIds)
    : { data: [], error: null };
  if (staffError) return NextResponse.json({ error: "Unable to load staff payment attribution." }, { status: 500 });

  const staffNames = new Map((staffRows || []).map(person => [person.id, person.display_name]));
  const payments = (rows || []).map(row => ({
    id: row.id,
    amountPence: Number(row.amount_pence || 0),
    subtotalPence: Number(row.subtotal_pence || row.amount_pence || 0),
    taxAmountPence: Number(row.tax_amount_pence || 0),
    totalAmountPence: Number(row.total_amount_pence || row.amount_pence || 0),
    refundedPence: Number(row.refunded_pence || 0),
    currency: String(row.currency || "GBP").toUpperCase(),
    status: row.status,
    reference: row.reference,
    staffName: row.staff_id ? staffNames.get(row.staff_id) || "Former staff member" : "Not attributed",
    customerEmail: row.customer_email,
    paidAt: row.paid_at,
    createdAt: row.created_at
  }));

  const { data: summaryRows, error: summaryError } = context.membership.role === "collector"
    ? await context.db.rpc("quickpay_staff_financial_summary", { p_business_id: context.business.id, p_staff_id: context.user.id })
    : await context.db.rpc("quickpay_business_financial_summary", { p_business_id: context.business.id });
  const summary = Array.isArray(summaryRows) ? summaryRows[0] : summaryRows;
  if (summaryError) return NextResponse.json({ error: "Unable to calculate business totals. Check the latest operations migration." }, { status: 500 });
  return NextResponse.json({
    payments,
    summary: {
      transactionCount: Number(summary?.total_transactions || 0),
      paidCount: Number(summary?.paid_transactions || 0),
      grossPence: Number(summary?.gross_pence || 0),
      refundedPence: Number(summary?.refunded_pence || 0),
      taxRecordedPence: Number(summary?.tax_recorded_pence || 0),
      netPence: Number(summary?.net_pence || 0)
    },
    pagination: { page, pageSize, total: count || 0, pages: Math.max(1, Math.ceil((count || 0) / pageSize)) }
  });
}
