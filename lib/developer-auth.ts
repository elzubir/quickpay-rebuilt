import { NextResponse } from "next/server";
import { getBusinessUser } from "@/lib/business-auth";

export async function getQuickPayDeveloper(request: Request) {
  const auth = await getBusinessUser(request);
  if (!auth.ok) return { ok: false as const, error: auth.error };
  const configured = (process.env.QUICKPAY_DEVELOPER_EMAILS || "elzubirkuk@gmail.com")
    .split(",").map(value => value.trim().toLowerCase()).filter(Boolean);
  const email = auth.user.email?.trim().toLowerCase();
  if (!email || !configured.includes(email)) {
    return { ok: false as const, error: NextResponse.json({ error: "Developer access is restricted." }, { status: 403 }) };
  }
  return { ok: true as const, ...auth };
}
