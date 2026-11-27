import { NextResponse } from "next/server";
import { getBusinessContext, hasBusinessPermission } from "@/lib/business-auth";
import { memberPaymentOrFilter } from "@/lib/payment-access.mjs";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!hasBusinessPermission(context, "qr.view")) {
    return NextResponse.json({ error: "You do not have permission to view QR analytics." }, { status: 403 });
  }

  const now = Date.now();
  const sevenDaysAgo = new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString();
  const thirtyDaysAgo = new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString();
  const viewAll = hasBusinessPermission(context, "payments.view_all");
  let memberLegacyStaffProfileId: string | null = null;
  if (!viewAll) {
    const { data: memberProfile, error: memberProfileError } = await context.db
      .from("business_member_profiles")
      .select("legacy_staff_profile_id")
      .eq("business_id", context.business.id)
      .eq("membership_id", context.membership.id)
      .maybeSingle();
    if (memberProfileError) {
      return NextResponse.json({ error: "Unable to verify QR analytics access." }, { status: 503 });
    }
    memberLegacyStaffProfileId = memberProfile?.legacy_staff_profile_id || null;
  }
  const memberFilter = viewAll
    ? null
    : memberPaymentOrFilter(context.membership.id, memberLegacyStaffProfileId);

  let allTimeQuery = context.db.from("qr_scans")
    .select("id", { count: "exact", head: true }).eq("business_id", context.business.id);
  let sevenDaysQuery = context.db.from("qr_scans").select("id", { count: "exact", head: true })
    .eq("business_id", context.business.id).gte("scanned_at", sevenDaysAgo);
  let lastThirtyQuery = context.db.from("qr_scans")
    .select("membership_id,business_location_id,qr_code_id,staff_id,scanned_at")
    .eq("business_id", context.business.id).gte("scanned_at", thirtyDaysAgo)
    .order("scanned_at", { ascending: false }).limit(10000);
  let paymentsQuery = context.db.from("payment_transactions")
    .select("id,amount_pence,refunded_pence,status,paid_at,membership_id,business_location_id,qr_code_id", { count: "exact" })
    .eq("business_id", context.business.id)
    .in("status", ["paid", "partially_refunded", "refunded"])
    .gte("paid_at", thirtyDaysAgo)
    .limit(10000);
  if (memberFilter) {
    allTimeQuery = allTimeQuery.or(memberFilter);
    sevenDaysQuery = sevenDaysQuery.or(memberFilter);
    lastThirtyQuery = lastThirtyQuery.or(memberFilter);
    paymentsQuery = paymentsQuery.or(memberFilter);
  }

  const [allTime, lastSevenDays, lastThirtyDays, recentPayments] = await Promise.all([
    allTimeQuery, sevenDaysQuery, lastThirtyQuery, paymentsQuery
  ]);

  if (allTime.error || lastSevenDays.error || lastThirtyDays.error || recentPayments.error) {
    console.error("business_qr_analytics_error",
      allTime.error?.message || lastSevenDays.error?.message ||
      lastThirtyDays.error?.message || recentPayments.error?.message);
    return NextResponse.json({ error: "Unable to load QR analytics." }, { status: 500 });
  }

  const scans = lastThirtyDays.data || [];
  const legacyStaffIds = [...new Set(scans.map(scan => scan.staff_id).filter((id): id is string => Boolean(id)))];
  let profilesQuery = context.db.from("business_member_profiles")
    .select("membership_id,display_name,legacy_staff_profile_id,business_location_id")
    .eq("business_id", context.business.id);
  if (!viewAll) profilesQuery = profilesQuery.eq("membership_id", context.membership.id);
  const [profilesResult, legacyStaffResult] = await Promise.all([
    profilesQuery,
    legacyStaffIds.length
      ? context.db.from("staff_profiles").select("id,display_name,business_location_id")
          .eq("business_id", context.business.id).in("id", legacyStaffIds)
      : Promise.resolve({ data: [], error: null })
  ]);
  if (profilesResult.error || legacyStaffResult.error) {
    return NextResponse.json({ error: "Unable to resolve QR scan attribution." }, { status: 500 });
  }

  const profileByMembership = new Map((profilesResult.data || []).map(profile => [profile.membership_id, profile]));
  const profileByLegacyStaff = new Map((profilesResult.data || [])
    .filter(profile => profile.legacy_staff_profile_id)
    .map(profile => [profile.legacy_staff_profile_id as string, profile]));
  const legacyStaffNames = new Map((legacyStaffResult.data || []).map(row => [row.id, row.display_name]));
  const staffCounts = new Map<string, { displayName: string; scans: number }>();
  const locationCounts = new Map<string, { displayName: string; scans: number }>();

  for (const scan of scans) {
    const member = scan.membership_id
      ? profileByMembership.get(scan.membership_id)
      : scan.staff_id ? profileByLegacyStaff.get(scan.staff_id) : undefined;
    const membershipId = scan.membership_id || member?.membership_id;
    if (membershipId) {
      const current = staffCounts.get(membershipId) || {
        displayName: member?.display_name || "Team member",
        scans: 0
      };
      current.scans += 1;
      staffCounts.set(membershipId, current);
    } else if (scan.staff_id) {
      const current = staffCounts.get(scan.staff_id) || {
        displayName: legacyStaffNames.get(scan.staff_id) || "Former staff member",
        scans: 0
      };
      current.scans += 1;
      staffCounts.set(scan.staff_id, current);
    }

    const locationId = scan.business_location_id || member?.business_location_id || null;
    if (locationId) {
      const current = locationCounts.get(locationId) || { displayName: "Business location", scans: 0 };
      current.scans += 1;
      locationCounts.set(locationId, current);
    }
  }

  const locationIds = [...locationCounts.keys()];
  const { data: locations, error: locationsError } = locationIds.length
    ? await context.db.from("business_locations").select("id,name")
        .eq("business_id", context.business.id).in("id", locationIds)
    : { data: [], error: null };
  if (locationsError) return NextResponse.json({ error: "Unable to load location scan attribution." }, { status: 500 });
  const locationNames = new Map((locations || []).map(location => [location.id, location.name]));
  const byLocation = [...locationCounts.entries()].map(([locationId, item]) => ({
    locationId,
    displayName: locationNames.get(locationId) || item.displayName,
    scans: item.scans
  })).sort((a, b) => b.scans - a.scans);

  const payments = recentPayments.data || [];
  const payments30d = {
    count: recentPayments.count || 0,
    netPence: payments.reduce((sum, row) =>
      sum + Math.max(0, Number(row.amount_pence || 0) - Number(row.refunded_pence || 0)), 0),
    sampleCapped: payments.length === 10000
  };

  return NextResponse.json({
    allTimeScans: allTime.count || 0,
    scans7d: lastSevenDays.count || 0,
    scans30d: scans.length,
    capped: scans.length === 10000,
    staff: [...staffCounts.entries()].map(([staffId, item]) => ({
      staffId,
      displayName: item.displayName,
      scans: item.scans
    })).sort((a, b) => b.scans - a.scans),
    locations: byLocation,
    payments30d
  }, { headers: { "Cache-Control": "private, no-store" } });
}
