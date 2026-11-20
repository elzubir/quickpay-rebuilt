import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST() {
  return NextResponse.json({ error: "Staff ID and PIN invitations have been retired. Business owners must send a verified email invitation." }, { status: 410 });
}
