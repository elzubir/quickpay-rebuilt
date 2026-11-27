import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getBusinessContext, hasBusinessPermission } from "@/lib/business-auth";

export const runtime = "nodejs";

function validUuid(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

async function writeAudit(
  context: Extract<Awaited<ReturnType<typeof getBusinessContext>>, { ok: true }>,
  action: string,
  targetId: string,
  details: Record<string, unknown>
) {
  const { error } = await context.db.from("business_audit_logs").insert({
    business_id: context.business.id,
    actor_user_id: context.user.id,
    action,
    target_type: "business_qr_code",
    target_id: targetId,
    details
  });
  if (error) throw error;
}

async function getQrLabel(
  context: Extract<Awaited<ReturnType<typeof getBusinessContext>>, { ok: true }>,
  qr: { qr_type: string; membership_id: string | null; business_location_id: string | null }
) {
  if (qr.qr_type === "business") return "Business payment";
  if (qr.qr_type === "member" && qr.membership_id) {
    const { data } = await context.db.from("business_member_profiles")
      .select("display_name").eq("business_id", context.business.id)
      .eq("membership_id", qr.membership_id).maybeSingle();
    return data?.display_name || "Team member";
  }
  if (qr.business_location_id) {
    const { data } = await context.db.from("business_locations")
      .select("name").eq("business_id", context.business.id)
      .eq("id", qr.business_location_id).maybeSingle();
    return data?.name || "Business location";
  }
  return "QR payment";
}

export async function GET(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!hasBusinessPermission(context, "qr.view")) {
    return NextResponse.json({ error: "You do not have permission to view QR codes." }, { status: 403 });
  }

  let qrQuery = context.db.from("business_qr_codes")
    .select("id,qr_type,membership_id,business_location_id,public_token,active,created_at,updated_at")
    .eq("business_id", context.business.id);
  // Staff may inspect their own payment QR; workspace-wide QR visibility
  // requires the explicit all-payments permission.
  if (!hasBusinessPermission(context, "payments.view_all")) {
    qrQuery = qrQuery.eq("membership_id", context.membership.id);
  }
  const { data, error } = await qrQuery
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) {
    console.error("business_qr_list_error", error.message);
    return NextResponse.json({ error: "Unable to load business QR codes." }, { status: 500 });
  }

  const membershipIds = [...new Set((data || []).map(qr => qr.membership_id).filter((id): id is string => Boolean(id)))];
  const locationIds = [...new Set((data || []).map(qr => qr.business_location_id).filter((id): id is string => Boolean(id)))];
  const [membersResult, locationsResult] = await Promise.all([
    membershipIds.length
      ? context.db.from("business_member_profiles").select("membership_id,display_name")
          .eq("business_id", context.business.id).in("membership_id", membershipIds)
      : Promise.resolve({ data: [], error: null }),
    locationIds.length
      ? context.db.from("business_locations").select("id,name")
          .eq("business_id", context.business.id).in("id", locationIds)
      : Promise.resolve({ data: [], error: null })
  ]);
  if (membersResult.error || locationsResult.error) {
    return NextResponse.json({ error: "Unable to resolve QR destination names." }, { status: 500 });
  }
  const memberNames = new Map((membersResult.data || []).map(item => [item.membership_id, item.display_name]));
  const locationNames = new Map((locationsResult.data || []).map(item => [item.id, item.name]));
  const qrCodes = (data || []).map(qr => ({
    id: qr.id,
    qrType: qr.qr_type,
    membershipId: qr.membership_id,
    locationId: qr.business_location_id,
    publicToken: qr.public_token,
    active: qr.active,
    createdAt: qr.created_at,
    name: qr.qr_type === "business" ? "Business payment"
      : qr.membership_id ? memberNames.get(qr.membership_id) || "Team member"
      : qr.business_location_id ? locationNames.get(qr.business_location_id) || "Business location"
      : "QR payment"
  }));

  return NextResponse.json({ qrCodes }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!hasBusinessPermission(context, "qr.manage")) {
    return NextResponse.json({ error: "You do not have permission to manage QR codes." }, { status: 403 });
  }

  try {
    const body = await request.json() as { qrType?: unknown; membershipId?: unknown; locationId?: unknown };
    const qrType = body.qrType;
    const membershipId = body.membershipId;
    const locationId = body.locationId;
    if (!["business", "member", "location"].includes(String(qrType))) {
      return NextResponse.json({ error: "Choose a valid QR destination." }, { status: 400 });
    }

    let resolvedMembershipId: string | null = null;
    let resolvedLocationId: string | null = null;

    if (qrType === "member") {
      if (!validUuid(membershipId)) return NextResponse.json({ error: "Choose a valid team member." }, { status: 400 });
      const { data: member, error } = await context.db.from("business_members")
        .select("id,active,removed_at,suspended_at")
        .eq("id", membershipId).eq("business_id", context.business.id).maybeSingle();
      if (error) throw error;
      if (!member || !member.active || member.removed_at || member.suspended_at) {
        return NextResponse.json({ error: "Only an active, unsuspended team member can have a payment QR." }, { status: 409 });
      }
      resolvedMembershipId = member.id;
      if (locationId !== undefined && locationId !== null && locationId !== "") {
        if (!validUuid(locationId)) return NextResponse.json({ error: "Choose a valid business location." }, { status: 400 });
        resolvedLocationId = locationId;
      } else {
        const { data: profile } = await context.db.from("business_member_profiles")
          .select("business_location_id").eq("business_id", context.business.id)
          .eq("membership_id", member.id).maybeSingle();
        resolvedLocationId = profile?.business_location_id || null;
      }
    } else if (qrType === "location") {
      if (!validUuid(locationId)) return NextResponse.json({ error: "Choose a valid business location." }, { status: 400 });
      resolvedLocationId = locationId;
    }

    if (resolvedLocationId) {
      const { data: location, error } = await context.db.from("business_locations")
        .select("id,active").eq("id", resolvedLocationId)
        .eq("business_id", context.business.id).maybeSingle();
      if (error) throw error;
      if (!location || !location.active) return NextResponse.json({ error: "Choose an active location in this business." }, { status: 400 });
    }

    const existingQuery = context.db.from("business_qr_codes")
      .select("id,qr_type,membership_id,business_location_id,public_token,active,created_at,updated_at")
      .eq("business_id", context.business.id).eq("qr_type", qrType).eq("active", true);
    const existing = qrType === "business"
      ? await existingQuery.is("membership_id", null).is("business_location_id", null).maybeSingle()
      : qrType === "member"
        ? await existingQuery.eq("membership_id", resolvedMembershipId).maybeSingle()
        : await existingQuery.eq("business_location_id", resolvedLocationId).maybeSingle();
    if (existing.error) throw existing.error;
    if (existing.data) {
      return NextResponse.json({ qrCode: { ...existing.data, qrType: existing.data.qr_type, membershipId: existing.data.membership_id, locationId: existing.data.business_location_id, publicToken: existing.data.public_token, name: await getQrLabel(context, existing.data) }, alreadyExists: true });
    }

    const token = randomBytes(32).toString("hex");
    const { data: inserted, error: insertError } = await context.db.from("business_qr_codes")
      .insert({
        business_id: context.business.id,
        qr_type: qrType,
        membership_id: resolvedMembershipId,
        business_location_id: resolvedLocationId,
        public_token: token,
        active: true
      })
      .select("id,qr_type,membership_id,business_location_id,public_token,active,created_at,updated_at")
      .single();
    if (insertError) {
      if (insertError.code === "23505") {
        return NextResponse.json({ error: "An active QR code already exists for this destination. Refresh the QR list." }, { status: 409 });
      }
      throw insertError;
    }

    await writeAudit(context, "qr.created", inserted.id, {
      qrType, membershipId: resolvedMembershipId, locationId: resolvedLocationId
    });
    return NextResponse.json({
      qrCode: {
        id: inserted.id, qrType: inserted.qr_type, membershipId: inserted.membership_id,
        locationId: inserted.business_location_id, publicToken: inserted.public_token,
        active: inserted.active, createdAt: inserted.created_at,
        name: await getQrLabel(context, inserted)
      }
    }, { status: 201 });
  } catch (error) {
    console.error("business_qr_create_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Unable to create this QR code." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!hasBusinessPermission(context, "qr.manage")) {
    return NextResponse.json({ error: "You do not have permission to manage QR codes." }, { status: 403 });
  }

  try {
    const body = await request.json() as { id?: unknown; active?: unknown };
    if (!validUuid(body.id) || body.active !== false) {
      return NextResponse.json({ error: "Choose a QR code to deactivate." }, { status: 400 });
    }
    const { data, error } = await context.db.from("business_qr_codes")
      .update({ active: false, updated_at: new Date().toISOString() })
      .eq("id", body.id).eq("business_id", context.business.id)
      .eq("active", true).select("id,qr_type,membership_id,business_location_id").maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "This active QR code could not be found." }, { status: 404 });
    await writeAudit(context, "qr.deactivated", data.id, { qrType: data.qr_type });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("business_qr_update_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Unable to update this QR code." }, { status: 500 });
  }
}
