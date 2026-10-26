import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/staff-auth";
export const runtime="nodejs";
export async function POST(request:Request){
 const ctx=await getStaffContext(request);if("error" in ctx)return ctx.error;
 if(ctx.profile.role!=="owner")return NextResponse.json({error:"Only the owner can add staff."},{status:403});
 try{
  const body=await request.json() as {email?:unknown;displayName?:unknown};
  const email=typeof body.email==="string"?body.email.trim().toLowerCase():"",displayName=typeof body.displayName==="string"?body.displayName.trim().slice(0,100):"";
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return NextResponse.json({error:"Enter a valid staff email address."},{status:400});
  if(!displayName)return NextResponse.json({error:"Enter the staff member's name."},{status:400});
  if(email===(process.env.QUICKPAY_OWNER_EMAIL||"elzubirkuk@gmail.com").trim().toLowerCase())return NextResponse.json({error:"The owner email cannot be added as a staff member."},{status:400});
  const {data:existing}=await ctx.db.from("staff_profiles").select("id,active").eq("email",email).maybeSingle();
  if(existing?.active)return NextResponse.json({error:"That email is already on the staff team."},{status:409});
  const redirectTo=(process.env.NEXT_PUBLIC_APP_URL||"https://quickpay-rebuilt.vercel.app").replace(/\/$/,"")+"/staff";
  const {data:invited,error:inviteError}=await ctx.db.auth.admin.inviteUserByEmail(email,{redirectTo,data:{full_name:displayName}});
  let user=invited?.user||null;
  if(inviteError||!user){const {data:listed,error:listError}=await ctx.db.auth.admin.listUsers({page:1,perPage:1000});user=!listError?(listed.users.find(u=>u.email?.toLowerCase()===email)||null):null;if(!user)return NextResponse.json({error:inviteError?.message||"Could not invite this email. Check Supabase Auth settings."},{status:400});}
  const {error:saveError}=await ctx.db.from("staff_profiles").upsert({id:user.id,email,display_name:displayName,role:"staff",active:true},{onConflict:"id"});
  if(saveError)return NextResponse.json({error:"The account exists but the staff profile could not be saved. Apply the latest staff portal schema in Supabase."},{status:500});
  return NextResponse.json({ok:true,message:"Staff member added. They can sign in using an email link.",staff:{email,display_name:displayName}});
 }catch(e){console.error("staff_invite_error",e instanceof Error?e.message:"unknown");return NextResponse.json({error:"Unable to add staff. Check server and Supabase configuration."},{status:500});}
}