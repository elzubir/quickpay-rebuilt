import { NextResponse } from "next/server";

export const runtime = "nodejs";

// Legacy Staff ID/PIN endpoints are intentionally retired. Team access is
// managed through /api/businesses/team and verified email invitations.
function retired() {
  return NextResponse.json(
    { error: "This legacy staff endpoint has been retired. Use verified QuickPay account access." },
    { status: 410 }
  );
}

export async function GET() { return retired(); }
export async function POST() { return retired(); }
export async function PATCH() { return retired(); }
export async function DELETE() { return retired(); }
