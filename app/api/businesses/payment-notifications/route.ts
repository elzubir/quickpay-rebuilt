import { NextResponse } from "next/server";
import { getBusinessContext, hasBusinessPermission } from "@/lib/business-auth";
import { memberPaymentOrFilter } from "@/lib/payment-access.mjs";

export const runtime = "nodejs";

function validUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

async function memberPaymentIds(context: Extract<Awaited<ReturnType<typeof getBusinessContext>>, { ok: true }>) {
  const { data: memberProfile, error: memberProfileError } = await context.db
    .from("business_member_profiles")
    .select("legacy_staff_profile_id")
    .eq("business_id", context.business.id)
    .eq("membership_id", context.membership.id)
    .maybeSingle();
  if (memberProfileError) throw memberProfileError;
  const { data, error } = await context.db.from("payment_transactions")
    .select("id")
    .eq("business_id", context.business.id)
    .or(memberPaymentOrFilter(context.membership.id, memberProfile?.legacy_staff_profile_id || null))
    .limit(5000);
  if (error) throw error;
  return (data || []).map(row => row.id);
}

export async function GET(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  const canViewPayments = hasBusinessPermission(context, "payments.view") ||
    hasBusinessPermission(context, "payments.view_all");
  const canViewAllPayments = hasBusinessPermission(context, "payments.view_all");
  const canViewPayouts = hasBusinessPermission(context, "payouts.view");
  if (!canViewPayments && !canViewPayouts) {
    return NextResponse.json({ error: "You do not have permission to view payment alerts." }, { status: 403 });
  }

  try {
    let query = context.db.from("business_payment_notifications")
      .select("id,payment_transaction_id,event_category,severity,title,message,read_at,created_at")
      .eq("business_id", context.business.id)
      .order("created_at", { ascending: false })
      .limit(50);

    if (canViewAllPayments) {
      if (!canViewPayouts) query = query.not("payment_transaction_id", "is", null);
    } else {
      const ids = canViewPayments ? await memberPaymentIds(context) : [];
      if (ids.length && canViewPayouts) {
        query = query.or(`payment_transaction_id.in.(${ids.join(",")}),payment_transaction_id.is.null`);
      } else if (ids.length) {
        query = query.in("payment_transaction_id", ids);
      } else if (canViewPayouts) {
        query = query.is("payment_transaction_id", null);
      } else {
        return NextResponse.json({ notifications: [], unreadCount: 0 });
      }
    }

    const { data, error } = await query;
    if (error) throw error;
    const notifications = (data || []).map(row => ({
      id: row.id,
      paymentId: row.payment_transaction_id,
      category: row.event_category,
      severity: row.severity,
      title: row.title,
      message: row.message,
      readAt: row.read_at,
      createdAt: row.created_at
    }));
    return NextResponse.json({
      notifications,
      unreadCount: notifications.filter(item => !item.readAt).length
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("business_payment_notifications_load_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Unable to load payment alerts." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  const canViewPayments = hasBusinessPermission(context, "payments.view") ||
    hasBusinessPermission(context, "payments.view_all");
  const canViewAllPayments = hasBusinessPermission(context, "payments.view_all");
  const canViewPayouts = hasBusinessPermission(context, "payouts.view");
  if (!canViewPayments && !canViewPayouts) {
    return NextResponse.json({ error: "You do not have permission to update payment alerts." }, { status: 403 });
  }

  try {
    const body = await request.json().catch(() => ({})) as { id?: unknown };
    const id = typeof body.id === "string" ? body.id.trim() : "";
    if (!validUuid(id)) return NextResponse.json({ error: "Choose a valid payment alert." }, { status: 400 });

    let query = context.db.from("business_payment_notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", id)
      .eq("business_id", context.business.id)
      .is("read_at", null);

    if (canViewAllPayments) {
      if (!canViewPayouts) query = query.not("payment_transaction_id", "is", null);
    } else {
      const ids = canViewPayments ? await memberPaymentIds(context) : [];
      if (ids.length && canViewPayouts) {
        query = query.or(`payment_transaction_id.in.(${ids.join(",")}),payment_transaction_id.is.null`);
      } else if (ids.length) {
        query = query.in("payment_transaction_id", ids);
      } else if (canViewPayouts) {
        query = query.is("payment_transaction_id", null);
      } else {
        return NextResponse.json({ error: "Payment alert not found." }, { status: 404 });
      }
    }

    const { data, error } = await query.select("id").maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Payment alert not found or already read." }, { status: 404 });
    return NextResponse.json({ ok: true, id: data.id });
  } catch (error) {
    console.error("business_payment_notification_update_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Unable to update this payment alert." }, { status: 500 });
  }
}
