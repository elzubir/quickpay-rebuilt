import { NextResponse } from "next/server";
import { getBusinessContext } from "@/lib/business-auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const context = await getBusinessContext(request);
  if ("error" in context) return context.error;

  const { data: rows, error } = await context.db.from("payment_transactions")
    .select("id,stripe_session_id,stripe_payment_intent_id,amount_pence,subtotal_pence,tax_amount_pence,total_amount_pence,refunded_pence,currency,status,reference,staff_id,customer_email,paid_at,created_at")
    .eq("business_id", context.business.id)
    .order("created_at", { ascending: false })
    .limit(100);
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
    currency: String(row.currency || "gbp").toUpperCase(),
    status: row.status,
    reference: row.reference,
    staffName: row.staff_id ? staffNames.get(row.staff_id) || "Former staff member" : "Not attributed",
    customerEmail: row.customer_email,
    paidAt: row.paid_at,
    createdAt: row.created_at
  }));

  const paid = payments.filter(payment => payment.status === "paid" || payment.status === "refunded");
  return NextResponse.json({
    payments,
    summary: {
      transactionCount: payments.length,
      grossPence: paid.reduce((sum, payment) => sum + payment.totalAmountPence, 0),
      refundedPence: payments.reduce((sum, payment) => sum + payment.refundedPence, 0),
      taxRecordedPence: paid.reduce((sum, payment) => sum + payment.taxAmountPence, 0)
    }
  });
}
