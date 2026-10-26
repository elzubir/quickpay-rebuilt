import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { NextResponse } from "next/server";
export async function getStaffContext(request: Request) {
 const token=request.headers.get("authorization")?.replace(/^Bearer\s+/i,"");
 if(!token)return {error:NextResponse.json({error:"Sign-in required."},{status:401})} as const;
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 if(!url||!anon)return {error:NextResponse.json({error:"Staff portal is not configured."},{status:503})} as const;
 const client=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data,error}=await client.auth.getUser(token);
 if(error||!data.user)return {error:NextResponse.json({error:"Your sign-in link has expired. Request a new one."},{status:401})} as const;
 const db=supabaseAdmin(),email=(data.user.email||"").trim().toLowerCase(),ownerEmail=(process.env.QUICKPAY_OWNER_EMAIL||"elzubirkuk@gmail.com").trim().toLowerCase();
 let {data:profile}=await db.from("staff_profiles").select("id,email,display_name,role,active").eq("id",data.user.id).maybeSingle();
 if(email&&email===ownerEmail){const {data:created}=await db.from("staff_profiles").upsert({id:data.user.id,email,display_name:profile?.display_name||data.user.user_metadata?.full_name||"QuickPay Owner",role:"owner",active:true},{onConflict:"id"}).select("id,email,display_name,role,active").single();if(created)profile=created;}
 if(!profile||profile.active!==true||(profile.email&&profile.email.toLowerCase()!==email))return {error:NextResponse.json({error:"This email is not on the active QuickPay staff team. Ask the owner for access."},{status:403})} as const;
 return {db,user:data.user,profile} as const;
}