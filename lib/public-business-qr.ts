import type { SupabaseClient } from "@supabase/supabase-js";

export type ResolvedPublicQr = {
  id: string;
  business_id: string;
  qr_type: "business" | "member" | "location";
  membership_id: string | null;
  business_location_id: string | null;
  staff_id: string | null;
  active: boolean;
  legacy: boolean;
};

export async function findPublicBusinessQr(
  db: SupabaseClient,
  token: string,
  allowInactive = false
): Promise<ResolvedPublicQr | null> {
  // Check modern rows before legacy fallback, even when inactive. Otherwise an
  // old staff_qr_codes row with the same token could silently reactivate a
  // deliberately deactivated migrated QR code.
  const modern = await db.from("business_qr_codes")
    .select("id,business_id,qr_type,membership_id,business_location_id,active")
    .eq("public_token", token)
    .maybeSingle();
  if (modern.error) throw modern.error;
  if (modern.data) {
    if (!allowInactive && !modern.data.active) return null;
    return { ...modern.data, staff_id: null, legacy: false } as ResolvedPublicQr;
  }

  let legacyQuery = db.from("staff_qr_codes")
    .select("id,business_id,staff_id,active")
    .eq("public_token", token);
  if (!allowInactive) legacyQuery = legacyQuery.eq("active", true);
  const legacy = await legacyQuery.maybeSingle();
  if (legacy.error) throw legacy.error;
  if (!legacy.data) return null;

  return {
    id: legacy.data.id,
    business_id: legacy.data.business_id,
    qr_type: "member",
    membership_id: null,
    business_location_id: null,
    staff_id: legacy.data.staff_id,
    active: legacy.data.active,
    legacy: true
  };
}
