import { NextResponse } from "next/server";
import { getBusinessContext, hasBusinessPermission } from "@/lib/business-auth";
import { memberPaymentOrFilter } from "@/lib/payment-access.mjs";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!hasBusinessPermission(context, "disputes.view")) {
    return NextResponse.json({ error: "You do not have permission to view disputes." }, { status: 403 });
  }

  let query = context.db.from("business_payment_disputes")
    .select("id,payment_transaction_id,provider_dispute_id,amount_pence,currency,reason,status,evidence_due_at,is_charge_refundable,provider_created_at,closed_at,created_at,updated_at")
    .eq("business_id", context.business.id)
    .order("created_at", { ascending: false })
    .limit(100);

  if (!hasBusinessPermission(context, "payments.view_all")) {
    const { data: memberProfile, error: memberProfileError } = await context.db
      .from("business_member_profiles")
      .select("legacy_staff_profile_id")
      .eq("business_id", context.business.id)
      .eq("membership_id", context.membership.id)
      .maybeSingle();
    if (memberProfileError) return NextResponse.json({ error: "Unable to verify dispute access." }, { status: 503 });
    const { data: ownPayments, error: ownPaymentsError } = await context.db.from("payment_transactions")
      .select("id")
      .eq("business_id", context.business.id)
      .or(memberPaymentOrFilter(context.membership.id, memberProfile?.legacy_staff_profile_id || null))
      .limit(5000);
    if (ownPaymentsError) return NextResponse.json({ error: "Unable to verify dispute access." }, { status: 500 });
    const ids = (ownPayments || []).map(row => row.id);
    if (!ids.length) return NextResponse.json({ disputes: [], total: 0 });
    query = query.in("payment_transaction_id", ids);
  }

  const { data: rows, error } = await query;
  if (error) {
    console.error("business_disputes_load_error", error.message);
    return NextResponse.json({ error: "Unable to load disputes. Confirm the latest payment migration is applied." }, { status: 500 });
  }

  const paymentIds = [...new Set((rows || []).map(row => row.payment_transaction_id))];
  const { data: payments, error: paymentsError } = paymentIds.length
    ? await context.db.from("payment_transactions")
        .select("id,reference,staff_id,membership_id,amount_pence,currency")
        .eq("business_id", context.business.id)
        .in("id", paymentIds)
    : { data: [], error: null };
  if (paymentsError) return NextResponse.json({ error: "Unable to load disputed payment references." }, { status: 500 });

  const paymentMap = new Map((payments || []).map(payment => [payment.id, payment]));
  const staffIds = [...new Set((payments || []).map(payment => payment.staff_id).filter((id): id is string => Boolean(id)))];
  const membershipIds = [...new Set((payments || []).map(payment => payment.membership_id).filter((id): id is string => Boolean(id)))];
  const [staffRowsResult, memberRowsResult] = await Promise.all([
    staffIds.length
      ? context.db.from("staff_profiles").select("id,display_name").eq("business_id", context.business.id).in("id", staffIds)
      : Promise.resolve({ data: [], error: null }),
    membershipIds.length
      ? context.db.from("business_member_profiles").select("membership_id,display_name").eq("business_id", context.business.id).in("membership_id", membershipIds)
      : Promise.resolve({ data: [], error: null })
  ]);
  if (staffRowsResult.error || memberRowsResult.error) return NextResponse.json({ error: "Unable to load dispute attribution." }, { status: 500 });
  const staffNames = new Map((staffRowsResult.data || []).map(person => [person.id, person.display_name]));
  const memberNames = new Map((memberRowsResult.data || []).map(person => [person.membership_id, person.display_name]));

  const disputes = (rows || []).map(row => {
    const payment = paymentMap.get(row.payment_transaction_id);
    return {
      id: row.id,
      paymentId: row.payment_transaction_id,
      providerReference: row.provider_dispute_id,
      amountPence: Number(row.amount_pence || 0),
      currency: String(row.currency || "gbp").toUpperCase(),
      reason: row.reason,
      status: row.status,
      evidenceDueAt: row.evidence_due_at,
      isChargeRefundable: row.is_charge_refundable,
      createdAt: row.provider_created_at || row.created_at,
      closedAt: row.closed_at,
      paymentReference: payment?.reference || "Service payment",
      staffName: payment?.membership_id
        ? memberNames.get(payment.membership_id) || "Former team member"
        : payment?.staff_id ? staffNames.get(payment.staff_id) || "Former staff member" : "Not attributed"
    };
  });

  return NextResponse.json({ disputes, total: disputes.length }, {
    headers: { "Cache-Control": "no-store" }
  });
}
