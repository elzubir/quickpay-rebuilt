import { NextResponse } from "next/server";
import { getBusinessContext, hasBusinessPermission } from "@/lib/business-auth";
import { paymentDateCutoff, sanitizePaymentSearch } from "@/lib/payment-reporting.mjs";
import { memberPaymentOrFilter } from "@/lib/payment-access.mjs";

export const runtime = "nodejs";

const PAYMENT_STATUSES = new Set(["all", "paid", "partially_refunded", "refunded", "failed", "payment_failed"]);
const PAYMENT_RANGES = new Set(["all", "7d", "30d"]);

export async function GET(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!hasBusinessPermission(context, "payments.view")) {
    return NextResponse.json({ error: "You do not have permission to view payments." }, { status: 403 });
  }

  const url = new URL(request.url);
  const page = Math.max(1, Math.min(100_000, Math.floor(Number(url.searchParams.get("page")) || 1)));
  const pageSize = Math.max(1, Math.min(100, Math.floor(Number(url.searchParams.get("pageSize")) || 100)));
  const requestedStatus = url.searchParams.get("status") || "all";
  const range = url.searchParams.get("range") || "all";
  const search = sanitizePaymentSearch(url.searchParams.get("search") || "");
  if (!PAYMENT_STATUSES.has(requestedStatus) || !PAYMENT_RANGES.has(range)) {
    return NextResponse.json({ error: "Invalid payment filters." }, { status: 400 });
  }

  const status = requestedStatus === "payment_failed" ? "failed" : requestedStatus;
  const from = (page - 1) * pageSize;
  const canViewAllPayments = hasBusinessPermission(context, "payments.view_all");
  const canSeeCustomerEmail = hasBusinessPermission(context, "customers.view_sensitive");
  let memberLegacyStaffProfileId: string | null = null;
  if (!canViewAllPayments) {
    const { data: memberProfile, error: memberProfileError } = await context.db
      .from("business_member_profiles")
      .select("legacy_staff_profile_id")
      .eq("business_id", context.business.id)
      .eq("membership_id", context.membership.id)
      .maybeSingle();
    if (memberProfileError) return NextResponse.json({ error: "Unable to verify your payment access." }, { status: 503 });
    memberLegacyStaffProfileId = memberProfile?.legacy_staff_profile_id || null;
  }
  let paymentQuery = context.db.from("payment_transactions")
    .select("id,stripe_session_id,stripe_payment_intent_id,amount_pence,subtotal_pence,tax_amount_pence,total_amount_pence,tip_amount_pence,refunded_pence,currency,status,reference,staff_id,membership_id,business_location_id,qr_code_id,customer_email,paid_at,created_at", { count: "exact" })
    .eq("business_id", context.business.id);

  if (!canViewAllPayments) {
    paymentQuery = paymentQuery.or(memberPaymentOrFilter(context.membership.id, memberLegacyStaffProfileId));
  }
  if (status !== "all") paymentQuery = paymentQuery.eq("status", status);
  if (range !== "all") {
    const cutoff = paymentDateCutoff(range);
    if (cutoff) {
      paymentQuery = paymentQuery.or(`paid_at.gte.${cutoff},and(paid_at.is.null,created_at.gte.${cutoff})`);
    }
  }
  if (search) {
    const [matchedStaffResult, matchedMembersResult] = await Promise.all([
      context.db.from("staff_profiles").select("id").eq("business_id", context.business.id).ilike("display_name", `%${search}%`).limit(100),
      context.db.from("business_member_profiles").select("membership_id").eq("business_id", context.business.id).ilike("display_name", `%${search}%`).limit(100)
    ]);
    if (matchedStaffResult.error || matchedMembersResult.error) {
      return NextResponse.json({ error: "Unable to search payment attribution." }, { status: 500 });
    }
    const staffIds = (matchedStaffResult.data || []).map(row => row.id).filter((id: unknown): id is string =>
      typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id)
    );
    const membershipIds = (matchedMembersResult.data || []).map(row => row.membership_id).filter((id: unknown): id is string =>
      typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id)
    );
    const terms = [`reference.ilike.%${search}%`];
    if (canSeeCustomerEmail) terms.push(`customer_email.ilike.%${search}%`);
    if (staffIds.length) terms.push(`staff_id.in.(${staffIds.join(",")})`);
    if (membershipIds.length) terms.push(`membership_id.in.(${membershipIds.join(",")})`);
    paymentQuery = paymentQuery.or(terms.join(","));
  }

  const { data: rows, error, count } = await paymentQuery
    .order("created_at", { ascending: false })
    .range(from, from + pageSize - 1);
  if (error) {
    console.error("business_payments_query_error", error.message);
    return NextResponse.json({ error: "Unable to load business payments." }, { status: 500 });
  }

  const canRefund = hasBusinessPermission(context, "payments.refund");
  const paymentIds = (rows || []).map(row => row.id);
  const { data: refundAttempts, error: refundAttemptsError } = canRefund && paymentIds.length
    ? await context.db.from("business_payment_refund_attempts")
        .select("payment_transaction_id,amount_pence,status")
        .eq("business_id", context.business.id)
        .in("payment_transaction_id", paymentIds)
    : { data: [], error: null };
  if (refundAttemptsError) {
    return NextResponse.json({ error: "Unable to load refund reservations." }, { status: 500 });
  }

  const refundTotals = new Map<string, { succeededPence: number; pendingPence: number }>();
  for (const attempt of refundAttempts || []) {
    const current = refundTotals.get(attempt.payment_transaction_id) || { succeededPence: 0, pendingPence: 0 };
    if (attempt.status === "succeeded") current.succeededPence += Number(attempt.amount_pence || 0);
    if (attempt.status === "pending") current.pendingPence += Number(attempt.amount_pence || 0);
    refundTotals.set(attempt.payment_transaction_id, current);
  }

  const staffIds = [...new Set((rows || []).map(row => row.staff_id).filter((id): id is string => Boolean(id)))];
  const membershipIds = [...new Set((rows || []).map(row => row.membership_id).filter((id): id is string => Boolean(id)))];
  const [staffRowsResult, memberRowsResult] = await Promise.all([
    staffIds.length
      ? context.db.from("staff_profiles").select("id,display_name").eq("business_id", context.business.id).in("id", staffIds)
      : Promise.resolve({ data: [], error: null }),
    membershipIds.length
      ? context.db.from("business_member_profiles").select("membership_id,display_name").eq("business_id", context.business.id).in("membership_id", membershipIds)
      : Promise.resolve({ data: [], error: null })
  ]);
  if (staffRowsResult.error || memberRowsResult.error) {
    return NextResponse.json({ error: "Unable to load payment attribution." }, { status: 500 });
  }
  const staffNames = new Map((staffRowsResult.data || []).map(person => [person.id, person.display_name]));
  const membershipNames = new Map((memberRowsResult.data || []).map(person => [person.membership_id, person.display_name]));
  const paymentRows = (rows || []).map(row => {
    const refundTotal = refundTotals.get(row.id) || { succeededPence: 0, pendingPence: 0 };
    const ledgerRefundedPence = Number(row.refunded_pence || 0);
    const refundedForAvailability = Math.max(ledgerRefundedPence, refundTotal.succeededPence);
    const refundablePence = canRefund
      ? Math.max(0, Number(row.amount_pence || 0) - refundedForAvailability - refundTotal.pendingPence)
      : 0;
    return {
      id: row.id,
      amountPence: Number(row.amount_pence || 0),
      subtotalPence: Number(row.subtotal_pence || row.amount_pence || 0),
      taxAmountPence: Number(row.tax_amount_pence || 0),
      totalAmountPence: Number(row.total_amount_pence || row.amount_pence || 0),
      tipPence: Number(row.tip_amount_pence || 0),
      refundedPence: ledgerRefundedPence,
      refundPending: canRefund && refundTotal.pendingPence > 0,
      refundablePence,
      currency: String(row.currency || "GBP").toUpperCase(),
      status: row.status,
      reference: row.reference,
      staffName: row.membership_id
        ? membershipNames.get(row.membership_id) || "Former team member"
        : row.staff_id ? staffNames.get(row.staff_id) || "Former staff member" : "Not attributed",
      customerEmail: canSeeCustomerEmail ? row.customer_email : null,
      paidAt: row.paid_at,
      createdAt: row.created_at
    };
  });

  const { data: summaryRows, error: summaryError } = !canViewAllPayments
    ? await context.db.rpc("quickpay_member_financial_summary", {
        p_business_id: context.business.id,
        p_membership_id: context.membership.id
      })
    : await context.db.rpc("quickpay_business_financial_summary", { p_business_id: context.business.id });
  const summary = Array.isArray(summaryRows) ? summaryRows[0] : summaryRows;
  if (summaryError) {
    return NextResponse.json({ error: "Unable to calculate business totals. Check the latest operations migration." }, { status: 500 });
  }

  return NextResponse.json({
    payments: paymentRows,
    summary: {
      transactionCount: Number(summary?.total_transactions || 0),
      paidCount: Number(summary?.paid_transactions || 0),
      grossPence: Number(summary?.gross_pence || 0),
      refundedPence: Number(summary?.refunded_pence || 0),
      taxRecordedPence: Number(summary?.tax_recorded_pence || 0),
      netPence: Number(summary?.net_pence || 0)
    },
    pagination: {
      page,
      pageSize,
      total: count || 0,
      pages: Math.max(1, Math.ceil((count || 0) / pageSize))
    },
    filters: { status: requestedStatus, range, search }
  }, { headers: { "Cache-Control": "no-store" } });
}
