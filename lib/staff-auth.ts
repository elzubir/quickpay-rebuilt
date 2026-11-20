import { createHash } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { verifyPinSession } from "@/lib/pin-auth";
import { NextResponse } from "next/server";
import { STAFF_IDLE_REMEMBERED_MS, STAFF_IDLE_SHORT_MS } from "@/lib/quickpay-devices";
export const STAFF_SESSION_COOKIE="quickpay_staff_session";
function readCookie(request:Request,name:string){const found=(request.headers.get("cookie")||"").split(";").map(v=>v.trim()).find(v=>v.startsWith(name+"="));if(!found)return "";try{return decodeURIComponent(found.slice(name.length+1));}catch{return "";}}
export function hashStaffSessionToken(token:string){return createHash("sha256").update(token).digest("hex");}
export async function getStaffContext(request:Request){
 return {error:NextResponse.json({error:"Legacy Staff ID and PIN sessions have been retired. Sign in with your verified QuickPay account."},{status:410})} as const;
 // Legacy PIN-session implementation intentionally disabled below.
 const cookieToken=readCookie(request,STAFF_SESSION_COOKIE);const bearer=request.headers.get("authorization")?.replace(/^Bearer\s+/i,"")||"";const token=cookieToken||bearer;
 if(!token)return {error:NextResponse.json({error:"Sign-in required."},{status:401})} as const;
 try{
  const db=supabaseAdmin();let profileId="";let legacyPinUpdatedAt:string|null=null;
  let sessionRecord:{id:string;staff_profile_id:string;business_id:string|null;remember_device:boolean;idle_expires_at:string;absolute_expires_at:string;pin_updated_at:string|null;revoked_at:string|null}|null=null;
  if(cookieToken){
   const {data:saved,error:readError}=await db.from("quickpay_staff_sessions").select("id,staff_profile_id,business_id,remember_device,idle_expires_at,absolute_expires_at,pin_updated_at,revoked_at").eq("token_hash",hashStaffSessionToken(cookieToken)).maybeSingle();
   if(readError)return {error:NextResponse.json({error:"Staff session registry is unavailable. Apply the QuickPay session migration."},{status:503})} as const;
   if(!saved||saved.revoked_at)return {error:NextResponse.json({error:"This device session is no longer active. Sign in again."},{status:401})} as const;
   const now=Date.now();if(new Date(saved.absolute_expires_at).getTime()<=now||new Date(saved.idle_expires_at).getTime()<=now){await db.from("quickpay_staff_sessions").update({revoked_at:new Date().toISOString(),revoked_reason:"expired"}).eq("id",saved.id);return {error:NextResponse.json({error:"Your staff session has expired. Sign in again."},{status:401})} as const;}
   sessionRecord=saved;profileId=saved.staff_profile_id;
  }else{
   const legacy=verifyPinSession(bearer);if(!legacy)return {error:NextResponse.json({error:"Your session has expired. Enter your passcode again."},{status:401})} as const;profileId=legacy.id;legacyPinUpdatedAt=legacy.pinUpdatedAt;
  }
  const {data:profile,error}=await db.from("staff_profiles").select("id,username,email,display_name,role,active,business_id,pin_updated_at").eq("id",profileId).maybeSingle();
  if(error||!profile||profile.active!==true)return {error:NextResponse.json({error:"This account is inactive or no longer exists."},{status:403})} as const;
  // A suspended business must not remain accessible through an already-issued
  // staff cookie. QR pages are separately blocked; enforce the same rule here.
  if(profile.business_id){
   const {data:business,error:businessError}=await db.from("businesses").select("status").eq("id",profile.business_id).maybeSingle();
   if(businessError)return {error:NextResponse.json({error:"The business access status could not be checked. Try again shortly."},{status:503})} as const;
   if(!business||business.status==="suspended")return {error:NextResponse.json({error:"This business workspace is currently unavailable."},{status:403})} as const;
  }
  if(sessionRecord&&(sessionRecord.business_id??null)!==(profile.business_id??null))return {error:NextResponse.json({error:"This session does not belong to this staff workspace."},{status:403})} as const;
  const expectedVersion=sessionRecord?sessionRecord.pin_updated_at:legacyPinUpdatedAt;
  if((profile.pin_updated_at??null)!==(expectedVersion??null)){if(sessionRecord)await db.from("quickpay_staff_sessions").update({revoked_at:new Date().toISOString(),revoked_reason:"passcode_changed"}).eq("id",sessionRecord.id);return {error:NextResponse.json({error:"Your passcode has changed. Sign in again."},{status:401})} as const;}
  if(sessionRecord){
   const now=Date.now();
   const idleExpiry=new Date(Math.min(now+(sessionRecord.remember_device?STAFF_IDLE_REMEMBERED_MS:STAFF_IDLE_SHORT_MS),new Date(sessionRecord.absolute_expires_at).getTime())).toISOString();
   const {data:refreshed,error:updateError}=await db.from("quickpay_staff_sessions")
     .update({last_seen_at:new Date().toISOString(),idle_expires_at:idleExpiry})
     .eq("id",sessionRecord.id).is("revoked_at",null).select("id").maybeSingle();
   if(updateError)return {error:NextResponse.json({error:"Your session could not be refreshed. Sign in again."},{status:503})} as const;
   if(!refreshed)return {error:NextResponse.json({error:"This device session has been revoked. Sign in again."},{status:401})} as const;
  }
  return {db,user:{id:profile.id,email:profile.email},profile,session:sessionRecord} as const;
 }catch{return {error:NextResponse.json({error:"Staff portal is not configured."},{status:503})} as const;}
}
