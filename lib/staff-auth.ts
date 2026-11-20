import { createHash } from "node:crypto";
import { NextResponse } from "next/server";

export const STAFF_SESSION_COOKIE = "quickpay_staff_session";

export function hashStaffSessionToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function getStaffContext(_request: Request) {
  return {
    error: NextResponse.json(
      { error: "Legacy Staff ID and PIN sessions have been retired. Sign in with your verified QuickPay account." },
      { status: 410 }
    )
  } as const;
}
