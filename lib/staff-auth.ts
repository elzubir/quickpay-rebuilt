import { supabaseAdmin } from "@/lib/supabase-admin";
import { verifyPinSession } from "@/lib/pin-auth";
import { NextResponse } from "next/server";

export async function getStaffContext(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\\s+/i, "");
  if (!token) return { error: NextResponse.json({ error: "Sign-in required." }, { status: 401 }) } as const;
  const session = verifyPinSession(token);
  if (!session) return { error: NextResponse.json({ error: "Your session has expired. Enter your passcode again." }, { status: 401 }) } as const;
  try {
    const db = supabaseAdmin();
    const { data: profile, error } = await db.from("staff_profiles")
      .select("id,username,email,display_name,role,active,business_id,pin_updated_at")
      .eq("id", session.id).maybeSingle();
    if (error || !profile || profile.active !== true) {
      return { error: NextResponse.json({ error: "This account is inactive or no longer exists." }, { status: 403 }) } as const;
    }
    // A PIN change/reset immediately invalidates every session issued with the old PIN.
    if ((profile.pin_updated_at ?? null) !== session.pinUpdatedAt) {
      return { error: NextResponse.json({ error: "Your passcode has changed. Sign in again." }, { status: 401 }) } as const;
    }
    return { db, user: { id: profile.id, email: profile.email }, profile } as const;
  } catch {
    return { error: NextResponse.json({ error: "Staff portal is not configured." }, { status: 503 }) } as const;
  }
}
