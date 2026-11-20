import { createHash } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { verifyPinSession } from "@/lib/pin-auth";
import { NextResponse } from "next/server";
import { STAFF_IDLE_REMEMBERED_MS, STAFF_IDLE_SHORT_MS } from "@/lib/quickpay-devices";
export const STAFF_SESSION_COOKIE="quickpay_staff_session";
function readCookie(request:Request,name:string){const found=(request.headers.get("cookie")||"").split(";").map(v=>v.trim()).find(v=>v.startsWith(name+"="));if(!found)return "";try{return decodeURIComponent(found.slice(name.length+1));}catch{return "";}}
export function hashStaffSessionToken(token:string){return createHash("sha256").update(token).digest("hex");}
export async function getStaffContext(_request:Request) {
 return { error: NextResponse.json({ error: "Legacy Staff ID and PIN sessions have been retired. Sign in with your verified QuickPay account." }, { status: 410 }) } as const;
}
