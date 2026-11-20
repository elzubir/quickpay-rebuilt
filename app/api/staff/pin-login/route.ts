import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST() {
  return NextResponse.json({ error: "Staff ID and PIN sign-in has been retired. Sign in with your verified QuickPay email account instead." }, { status: 410 });
}
