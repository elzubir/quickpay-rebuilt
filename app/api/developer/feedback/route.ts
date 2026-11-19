import { NextResponse } from "next/server";
import { getQuickPayDeveloper } from "@/lib/developer-auth";

export const runtime = "nodejs";
const categories = ["general","design","bug","content","feature"];
export async function GET(request: Request) {
  const auth = await getQuickPayDeveloper(request);
  if (!auth.ok) return auth.error;
  const { data, error } = await auth.db.from("quickpay_developer_feedback").select("id,page_path,category,message,status,admin_note,created_by_email,created_at,updated_at").order("created_at",{ascending:false}).limit(100);
  if (error) return NextResponse.json({ error: "Feedback inbox is unavailable. Apply the site-editor migration first." },{status:503});
  return NextResponse.json({ feedback: data || [] });
}
export async function POST(request: Request) {
  const auth = await getQuickPayDeveloper(request);
  if (!auth.ok) return auth.error;
  try {
    const body = await request.json() as Record<string,unknown>;
    const message = typeof body.message === "string" ? body.message.trim().slice(0,5000) : "";
    const category = typeof body.category === "string" && categories.includes(body.category) ? body.category : "general";
    const pagePath = typeof body.pagePath === "string" ? body.pagePath.trim().slice(0,240) : "/";
    if (message.length < 3) return NextResponse.json({error:"Write at least three characters."},{status:400});
    const { data,error } = await auth.db.from("quickpay_developer_feedback").insert({message,category,page_path:pagePath,created_by:auth.user.id,created_by_email:auth.user.email}).select("id,page_path,category,message,status,created_by_email,created_at").single();
    if(error) throw error;
    const { error: auditError } = await auth.db.from("quickpay_developer_audit").insert({actor_user_id:auth.user.id,action:"feedback_created",target:data.id,details:{category,pagePath}});
    if (auditError) throw auditError;
    return NextResponse.json({feedback:data});
  } catch {
    return NextResponse.json({error:"Could not save your feedback."},{status:500});
  }
}
export async function PATCH(request: Request) {
  const auth = await getQuickPayDeveloper(request);
  if (!auth.ok) return auth.error;
  try {
    const body = await request.json() as Record<string,unknown>;
    const id = typeof body.id === "string" ? body.id : "";
    const status = typeof body.status === "string" ? body.status : "";
    const note = typeof body.adminNote === "string" ? body.adminNote.trim().slice(0,2000) : "";
    if (!id || !["open","reviewing","resolved"].includes(status)) return NextResponse.json({error:"Invalid feedback update."},{status:400});
    const {data,error}=await auth.db.from("quickpay_developer_feedback").update({status,admin_note:note,updated_at:new Date().toISOString()}).eq("id",id).select("id,status,admin_note").single();
    if(error) throw error;
    const { error: auditError } = await auth.db.from("quickpay_developer_audit").insert({actor_user_id:auth.user.id,action:"feedback_updated",target:id,details:{status}});
    if (auditError) throw auditError;
    return NextResponse.json({feedback:data});
  } catch {
    return NextResponse.json({error:"Could not update feedback."},{status:500});
  }
}
