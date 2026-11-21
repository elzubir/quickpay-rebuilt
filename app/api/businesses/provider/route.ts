import { NextResponse } from "next/server";
import { getBusinessContext, hasBusinessPermission } from "@/lib/business-auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  if (!hasBusinessPermission(context, "business.settings")) {
    return NextResponse.json({ error: "You do not have permission to view payment-provider settings." }, { status: 403 });
  }

  const { data, error } = await context.db.from("business_provider_accounts")
    .select("provider,connection_status,details_submitted,charges_enabled,payouts_enabled,livemode,account_api_version,dashboard,fees_collector,losses_collector,requirements_due,disabled_reason,last_synced_at")
    .eq("business_id", context.business.id)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: "Unable to load payment-provider status." }, { status: 500 });
  return NextResponse.json({
    providers: data || [],
    connectEnabled: process.env.STRIPE_CONNECT_ENABLED === "true",
    testModeOnly: process.env.STRIPE_CONNECT_TEST_MODE_ONLY === "true"
  });
}
