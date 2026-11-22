import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { BUSINESS_ABSOLUTE_REMEMBERED_MS, BUSINESS_ABSOLUTE_SHORT_MS, BUSINESS_IDLE_REMEMBERED_MS, BUSINESS_IDLE_SHORT_MS, describeDevice, getSessionIdFromJwt, hashUserAgent } from "@/lib/quickpay-devices";

type AdminDb = ReturnType<typeof supabaseAdmin>;
export type BusinessSession = { id:string; auth_session_id:string; user_id:string; device_label:string; remember_device:boolean; created_at:string; last_seen_at:string; idle_expires_at:string; absolute_expires_at:string; revoked_at:string|null };
type BusinessUserResult = {ok:true;db:AdminDb;user:User;session:BusinessSession}|{ok:false;error:NextResponse};
type BusinessContextResult = {ok:false;error:NextResponse}|{ok:true;db:AdminDb;user:User;session:BusinessSession;membership:{business_id:string;role:string;active:boolean;permissions:Record<string, unknown>|null};business:{id:string;name:string;legal_name:string|null;business_type:string;industry:string|null;business_description:string|null;website_url:string|null;company_number:string|null;slug:string;status:string;logo_url:string|null;brand_primary_color:string;brand_accent_color:string;support_email:string|null;support_phone:string|null;country_code:string;currency:string}};
function expiry(remember:boolean){const now=Date.now();return {idle:new Date(now+(remember?BUSINESS_IDLE_REMEMBERED_MS:BUSINESS_IDLE_SHORT_MS)).toISOString(),absolute:new Date(now+(remember?BUSINESS_ABSOLUTE_REMEMBERED_MS:BUSINESS_ABSOLUTE_SHORT_MS)).toISOString()};}

export async function registerBusinessSession(db:AdminDb,token:string,user:User,request:Request,rememberDevice:boolean):Promise<{session:BusinessSession|null;error:string|null}>{
 const authSessionId=getSessionIdFromJwt(token);if(!authSessionId)return {session:null,error:"Your sign-in session could not be identified. Sign in again."};
 const {data:existing,error:readError}=await db.from("quickpay_business_sessions").select("id,auth_session_id,user_id,device_label,remember_device,created_at,last_seen_at,idle_expires_at,absolute_expires_at,revoked_at").eq("auth_session_id",authSessionId).maybeSingle();
 if(readError)return {session:null,error:"The device-session migration must be applied before sign-in can continue."};
 if(existing){
  if(existing.user_id!==user.id||existing.revoked_at)return {session:null,error:"This device session has been revoked. Sign in again."};
  const now=Date.now();if(new Date(existing.absolute_expires_at).getTime()<=now||new Date(existing.idle_expires_at).getTime()<=now){await db.from("quickpay_business_sessions").update({revoked_at:new Date().toISOString(),revoked_reason:"expired"}).eq("id",existing.id);return {session:null,error:"Your remembered session has expired. Sign in again."};}
  const ua=request.headers.get("user-agent")||"";const nextIdle=new Date(Math.min(now+(existing.remember_device?BUSINESS_IDLE_REMEMBERED_MS:BUSINESS_IDLE_SHORT_MS),new Date(existing.absolute_expires_at).getTime())).toISOString();
  const update:Record<string,string>={last_seen_at:new Date().toISOString(),idle_expires_at:nextIdle};if(!existing.device_label||existing.device_label==="Unknown browser")update.device_label=describeDevice(ua);
  const {data:refreshed,error:updateError}=await db.from("quickpay_business_sessions").update(update).eq("id",existing.id).is("revoked_at",null).select("id,auth_session_id,user_id,device_label,remember_device,created_at,last_seen_at,idle_expires_at,absolute_expires_at,revoked_at").single();
  if(updateError||!refreshed)return {session:null,error:"Your device session could not be refreshed. Sign in again."};return {session:refreshed as BusinessSession,error:null};
 }
 const ua=request.headers.get("user-agent")||"";const durations=expiry(rememberDevice);
 const {data:created,error:insertError}=await db.from("quickpay_business_sessions").insert({auth_session_id:authSessionId,user_id:user.id,device_label:describeDevice(ua),user_agent_hash:hashUserAgent(ua),remember_device:rememberDevice,idle_expires_at:durations.idle,absolute_expires_at:durations.absolute}).select("id,auth_session_id,user_id,device_label,remember_device,created_at,last_seen_at,idle_expires_at,absolute_expires_at,revoked_at").single();
 if(insertError||!created)return {session:null,error:"Could not register this device. Sign in again."};return {session:created as BusinessSession,error:null};
}

async function validateRegisteredBusinessSession(
  db: AdminDb, token: string, user: User, request: Request
): Promise<{ session: BusinessSession | null; error: string | null }> {
  const authSessionId = getSessionIdFromJwt(token);
  if (!authSessionId) return { session: null, error: "Your sign-in session could not be identified. Sign in again." };

  const { data: existing, error: readError } = await db.from("quickpay_business_sessions")
    .select("id,auth_session_id,user_id,device_label,remember_device,created_at,last_seen_at,idle_expires_at,absolute_expires_at,revoked_at")
    .eq("auth_session_id", authSessionId).maybeSingle();

  if (readError) return { session: null, error: "The device-session migration must be applied before continuing." };
  if (!existing || existing.user_id !== user.id) return { session: null, error: "This browser session is not registered. Sign in again." };
  if (existing.revoked_at) return { session: null, error: "This device session has been revoked. Sign in again." };

  const now = Date.now();
  if (new Date(existing.absolute_expires_at).getTime() <= now || new Date(existing.idle_expires_at).getTime() <= now) {
    await db.from("quickpay_business_sessions")
      .update({ revoked_at: new Date().toISOString(), revoked_reason: "expired" })
      .eq("id", existing.id).is("revoked_at", null);
    return { session: null, error: "Your remembered session has expired. Sign in again." };
  }

  const userAgent = request.headers.get("user-agent") || "";
  const idleWindow = existing.remember_device ? BUSINESS_IDLE_REMEMBERED_MS : BUSINESS_IDLE_SHORT_MS;
  const idleExpiry = new Date(Math.min(now + idleWindow, new Date(existing.absolute_expires_at).getTime())).toISOString();
  const update: Record<string, string> = {
    last_seen_at: new Date().toISOString(),
    idle_expires_at: idleExpiry
  };
  if (!existing.device_label || existing.device_label === "Unknown browser") {
    update.device_label = describeDevice(userAgent);
  }

  const { data: refreshed, error: updateError } = await db.from("quickpay_business_sessions")
    .update(update)
    .eq("id", existing.id)
    .eq("user_id", user.id)
    .is("revoked_at", null)
    .select("id,auth_session_id,user_id,device_label,remember_device,created_at,last_seen_at,idle_expires_at,absolute_expires_at,revoked_at")
    .maybeSingle();

  if (updateError || !refreshed) {
    return { session: null, error: "Your device session is no longer active. Sign in again." };
  }
  return { session: refreshed as BusinessSession, error: null };
}

export async function getBusinessUser(request: Request): Promise<BusinessUserResult> {
  const authorization = request.headers.get("authorization")?.trim() ?? "";
  const token = authorization.slice(0, 7).toLowerCase() === "bearer " ? authorization.slice(7).trim() : "";
  if (!token) {
    return { ok: false, error: NextResponse.json({ error: "Sign in to your business account." }, { status: 401 }) };
  }

  try {
    const db = supabaseAdmin();
    const { data, error } = await db.auth.getUser(token);
    if (error || !data.user) {
      return { ok: false, error: NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401 }) };
    }
    if (!data.user.email_confirmed_at) {
      return { ok: false, error: NextResponse.json({ error: "Confirm your email address before managing a business." }, { status: 403 }) };
    }

    // An API request may validate a registered browser, but must never silently
    // create or lengthen a remembered session. Registration happens at sign-in.
    const registered = await validateRegisteredBusinessSession(db, token, data.user, request);
    if (registered.error || !registered.session) {
      const status = registered.error?.includes("migration") ? 503 : 401;
      return { ok: false, error: NextResponse.json({ error: registered.error || "Device session unavailable." }, { status }) };
    }
    return { ok: true, db, user: data.user, session: registered.session };
  } catch {
    return { ok: false, error: NextResponse.json({ error: "Business services are temporarily unavailable." }, { status: 503 }) };
  }
}

export function hasBusinessPermission(context: { membership: { role: string; permissions?: unknown } }, permission: string): boolean {
 if (context.membership.role === "owner" || context.membership.role === "admin") return true;
 const permissions = context.membership.permissions;
 return (context.membership.role === "manager" || context.membership.role === "collector") && !!permissions && typeof permissions === "object" && (permissions as Record<string, unknown>)[permission] === true;
}

export async function getBusinessContext(request:Request):Promise<BusinessContextResult>{
 const auth=await getBusinessUser(request);if(!auth.ok)return {ok:false,error:auth.error};const requestedBusinessId=request.headers.get("x-business-id")?.trim();
 let query=auth.db.from("business_members").select("business_id,role,active,permissions").eq("user_id",auth.user.id).eq("active",true);if(requestedBusinessId)query=query.eq("business_id",requestedBusinessId);
 const {data:memberships,error}=await query.limit(2);if(error)return {ok:false,error:NextResponse.json({error:"Could not verify your business access."},{status:500})};
 if(!memberships?.length)return {ok:false,error:NextResponse.json({error:"You do not have access to this business."},{status:403})};
 if(!requestedBusinessId&&memberships.length>1)return {ok:false,error:NextResponse.json({error:"Choose a business before continuing.",requiresBusinessSelection:true},{status:409})};
 const membership=memberships[0];const {data:business,error:businessError}=await auth.db.from("businesses").select("id,name,legal_name,business_type,industry,business_description,website_url,company_number,slug,status,logo_url,brand_primary_color,brand_accent_color,support_email,support_phone,country_code,currency").eq("id",membership.business_id).maybeSingle();
 if(businessError||!business)return {ok:false,error:NextResponse.json({error:"Business workspace not found."},{status:404})};
 if(business.status==="suspended")return {ok:false,error:NextResponse.json({error:"This business workspace is suspended."},{status:403})};
 return {ok:true,db:auth.db,user:auth.user,session:auth.session,membership,business};
}
