import { NextResponse } from "next/server";
import { getBusinessContext, hasBusinessPermission } from "@/lib/business-auth";
import { paymentDateCutoff, sanitizePaymentSearch } from "@/lib/payment-reporting.mjs";

export const runtime = "nodejs";

function csvCell(value: unknown) {
  let text = String(value ?? "");
  // Prevent spreadsheet formula execution for user-controlled CSV cells.
  if (/^[\s\u0000-\u001f]*[=+\-@]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

export async function GET(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!hasBusinessPermission(context, "payments.export")) return NextResponse.json({ error: "You do not have permission to export payments." }, { status: 403 });
  const url = new URL(request.url);
  const status = url.searchParams.get("status") || "all";
  const range = url.searchParams.get("range") || "all";
  const search = sanitizePaymentSearch(url.searchParams.get("search") || "").toLowerCase();
  if (!["all", "paid", "partially_refunded", "refunded", "failed", "payment_failed"].includes(status) || !["all", "7d", "30d"].includes(range)) {
    return NextResponse.json({ error: "Invalid export filters." }, { status: 400 });
  }

  try {
    const rows: Record<string, any>[] = [];
    const batchSize = 1000;
    const hardLimit = 50000;
    const cutoffIso = paymentDateCutoff(range);
    for (let offset = 0; offset < hardLimit; offset += batchSize) {
      let query = context.db.from("payment_transactions")
        .select("id,amount_pence,subtotal_pence,tax_amount_pence,total_amount_pence,tip_amount_pence,refunded_pence,currency,status,reference,staff_id,customer_email,paid_at,created_at")
        .eq("business_id", context.business.id)
        .order("created_at", { ascending: false });
      // Collectors may export only their own attributed payments, matching the ledger API.
      if (context.membership.role === "collector") {
        query = query.eq("staff_id", context.user.id);
      }
      if (status !== "all") query = query.eq("status", status === "payment_failed" ? "failed" : status);
      // Match the UI's paidAt || createdAt date rule in SQL, so a short export
      // does not scan 50,000 older ledger rows before applying its date range.
      if (cutoffIso) query = query.or(`paid_at.gte.${cutoffIso},and(paid_at.is.null,created_at.gte.${cutoffIso})`);
      const { data, error } = await query.range(offset, offset + batchSize - 1);
      if (error) throw error;
      rows.push(...(data || []));
      if (!data || data.length < batchSize) break;
      if (offset + batchSize >= hardLimit) {
        return NextResponse.json({ error: "This export is larger than the current export limit. Narrow the date range and try again." }, { status: 413 });
      }
    }

    const staffIds = [...new Set(rows.map(row => row.staff_id).filter((id): id is string => Boolean(id)))];
    const { data: staffRows, error: staffError } = staffIds.length
      ? await context.db.from("staff_profiles").select("id,display_name").eq("business_id", context.business.id).in("id", staffIds)
      : { data: [], error: null };
    if (staffError) throw staffError;
    const staffNames = new Map((staffRows || []).map(person => [person.id, person.display_name]));
    const filtered = rows.filter(row => {
      if (search) {
        const staffName = row.staff_id ? staffNames.get(row.staff_id) || "Former staff member" : "Not attributed";
        const canViewCustomerEmail = context.membership.role === "owner" || context.membership.role === "admin";
        const haystack = [row.reference, canViewCustomerEmail ? row.customer_email : null, staffName].filter(Boolean).join(" ").toLowerCase();
        if (!haystack.includes(search)) return false;
      }
      return true;
    });

    const header = ["Date", "Reference", "Staff member", "Customer email", "Subtotal GBP", "Tax GBP", "Tip GBP", "Total GBP", "Refunded GBP", "Status"];
    const lines = [header.map(csvCell).join(",")];
    for (const row of filtered) {
      const stamp = row.paid_at || row.created_at;
      const staffName = row.staff_id ? staffNames.get(row.staff_id) || "Former staff member" : "Not attributed";
      lines.push([
        stamp ? new Date(stamp).toISOString() : "",
        row.reference || "Service payment", staffName,
        (context.membership.role === "owner" || context.membership.role === "admin") ? row.customer_email || "" : "",
        (Number(row.subtotal_pence || row.amount_pence || 0) / 100).toFixed(2),
        (Number(row.tax_amount_pence || 0) / 100).toFixed(2),
        (Number(row.tip_amount_pence || 0) / 100).toFixed(2),
        (Number(row.total_amount_pence || row.amount_pence || 0) / 100).toFixed(2),
        (Number(row.refunded_pence || 0) / 100).toFixed(2), row.status
      ].map(csvCell).join(","));
    }
    return new Response("\uFEFF" + lines.join("\r\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="quickpay-business-payments.csv"',
        "Cache-Control": "no-store"
      }
    });
  } catch (error) {
    console.error("business_payments_export_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Unable to export payment records. Please try again." }, { status: 500 });
  }
}
