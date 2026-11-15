import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/staff-auth";
export const runtime="nodejs";
export async function GET(request:Request){
 const c=await getStaffContext(request);if("error" in c)return c.error;const {db,profile}=c;
 let q=db.from("payment_transactions").select("id,amount_pence,refunded_pence,status,reference,paid_at,staff_id,customer_email").order("paid_at",{ascending:false});
 if(profile.role!=="owner") { q=q.eq("staff_id",profile.id); if(profile.business_id) q=q.eq("business_id",profile.business_id); else q=q.is("business_id",null); }
 else q=profile.business_id?q.eq("business_id",profile.business_id):q.is("business_id",null);
 const {data,error}=await q.limit(500);if(error)return NextResponse.json({error:"Unable to load payment records. Apply the latest Supabase schema."},{status:500});
 const rows=data||[],paid=rows.filter(x=>x.status==="paid"),net=(x:{amount_pence:number;refunded_pence:number})=>Math.max(0,x.amount_pence-(x.refunded_pence||0)),day=new Date();day.setHours(0,0,0,0);
 let sq=db.from("qr_scans").select("id",{count:"exact",head:true});
 if(profile.role!=="owner") { sq=sq.eq("staff_id",profile.id); if(profile.business_id) sq=sq.eq("business_id",profile.business_id); else sq=sq.is("business_id",null); }
 else sq=profile.business_id?sq.eq("business_id",profile.business_id):sq.is("business_id",null);
 const {count}=await sq;
 const customers=[...new Set(paid.map(x=>x.customer_email?.toLowerCase()).filter((x):x is string=>Boolean(x)))];
 let performance:{id:string;email:string|null;display_name:string;role:string;active:boolean;paidCount:number;netPence:number;scanCount:number}[]=[];
 if(profile.role==="owner"){
  let staffQuery=db.from("staff_profiles").select("id,username,email,display_name,role,active,created_at").eq("role","staff").order("created_at",{ascending:false});
  let scansQuery=db.from("qr_scans").select("staff_id");
  if(profile.business_id){staffQuery=staffQuery.eq("business_id",profile.business_id);scansQuery=scansQuery.eq("business_id",profile.business_id);}
  else {staffQuery=staffQuery.is("business_id",null);scansQuery=scansQuery.is("business_id",null);}
  const [{data:staff},{data:scans}]=await Promise.all([staffQuery,scansQuery]);
  performance=(staff||[]).map(s=>{const own=rows.filter(t=>t.staff_id===s.id&&t.status==="paid");return {...s,paidCount:own.length,netPence:own.reduce((n,t)=>n+net(t),0),scanCount:(scans||[]).filter(t=>t.staff_id===s.id).length};});
 }
 return NextResponse.json({profile:{id:profile.id,username:profile.username,email:profile.email||c.user.email,display_name:profile.display_name,role:profile.role},metrics:{paidCount:paid.length,paidTotalPence:paid.reduce((n,x)=>n+net(x),0),todayTotalPence:paid.filter(x=>x.paid_at&&new Date(x.paid_at)>=day).reduce((n,x)=>n+net(x),0),refundedPence:rows.reduce((n,x)=>n+(x.refunded_pence||0),0),scanCount:count||0,customerCount:customers.length},staffPerformance:performance,transactions:rows.slice(0,30).map(x=>({id:x.id,amountPence:x.amount_pence,refundedPence:x.refunded_pence||0,status:x.status,reference:x.reference,customerEmail:x.customer_email,paidAt:x.paid_at}))});
}