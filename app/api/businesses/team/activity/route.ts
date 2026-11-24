import { NextResponse } from "next/server";
import { getBusinessContext, hasBusinessPermission } from "@/lib/business-auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!hasBusinessPermission(context, "team.view_activity")) {
    return NextResponse.json({ error: "You do not have permission to view team security activity." }, { status: 403 });
  }
  const url = new URL(request.url);
  const requestedLimit = Number(url.searchParams.get("limit") || 50);
  const limit = Math.max(1, Math.min(100, Number.isFinite(requestedLimit) ? Math.floor(requestedLimit) : 50));

  const { data: rows, error } = await context.db.from("business_audit_logs")
    .select("id,actor_user_id,action,target_type,target_id,details,created_at")
    .eq("business_id", context.business.id)
    .or("action.like.team.%,action.like.staff.%")
    .order("created_at", { ascending: false }).limit(limit);
  if (error) return NextResponse.json({ error: "Could not load team activity." }, { status: 500 });

  const actorIds = [...new Set((rows || []).map(row => row.actor_user_id).filter((id): id is string => Boolean(id)))];
  const { data: profiles, error: profileError } = actorIds.length
    ? await context.db.from("business_member_profiles")
        .select("user_id,display_name,email").eq("business_id", context.business.id).in("user_id", actorIds)
    : { data: [], error: null };
  if (profileError) return NextResponse.json({ error: "Could not resolve activity participants." }, { status: 500 });
  const profileByUser = new Map((profiles || []).map(profile => [profile.user_id, profile]));

  return NextResponse.json({
    activity: (rows || []).map(row => {
      const actor = row.actor_user_id ? profileByUser.get(row.actor_user_id) : null;
      return {
        ...row,
        actor_name: actor?.display_name || (row.actor_user_id === context.user.id ? "You" : "QuickPay member"),
        actor_email: actor?.email || null
      };
    })
  });
}
