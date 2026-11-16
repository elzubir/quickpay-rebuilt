import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/staff-auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const context = await getStaffContext(request);
  if ("error" in context) return context.error;
  const { data, error } = await context.db.from("quickpay_staff_sessions")
    .select("id,device_label,remember_device,created_at,last_seen_at,idle_expires_at,absolute_expires_at,revoked_at")
    .eq("staff_profile_id", context.profile.id).is("revoked_at", null)
    .order("last_seen_at", { ascending: false });
  if (error) return NextResponse.json({ error: "Could not load remembered devices." }, { status: 503 });
  return NextResponse.json({
    sessions: (data || []).map(item => ({
      id: item.id, deviceLabel: item.device_label, rememberDevice: item.remember_device,
      createdAt: item.created_at, lastSeenAt: item.last_seen_at,
      idleExpiresAt: item.idle_expires_at, absoluteExpiresAt: item.absolute_expires_at,
      isCurrent: item.id === context.session?.id
    }))
  });
}

export async function DELETE(request: Request) {
  const context = await getStaffContext(request);
  if ("error" in context) return context.error;
  try {
    const body = await request.json() as { sessionId?: unknown };
    const sessionId = typeof body.sessionId === "string" ? body.sessionId : "";
    if (!sessionId) return NextResponse.json({ error: "Choose a device session." }, { status: 400 });
    if (sessionId === context.session?.id) return NextResponse.json({ error: "Use Sign out on this device to end your current session." }, { status: 400 });
    const { data, error } = await context.db.from("quickpay_staff_sessions")
      .update({ revoked_at: new Date().toISOString(), revoked_reason: "revoked_by_user" })
      .eq("id", sessionId).eq("staff_profile_id", context.profile.id).is("revoked_at", null)
      .select("id").maybeSingle();
    if (error) return NextResponse.json({ error: "This device could not be signed out." }, { status: 503 });
    if (!data) return NextResponse.json({ error: "That device was not found or is already signed out." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch { return NextResponse.json({ error: "Could not sign out that device." }, { status: 400 }); }
}
