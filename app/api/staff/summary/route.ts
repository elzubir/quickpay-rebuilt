import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase-admin";
export const runtime = "nodejs";
export async function GET(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return NextResponse.json({ error: "Sign-in required." }, { status: 401 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL; const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return NextResponse.json({ error: "Staff portal is not configured." }, { status: 503 });
  const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await auth.auth.getUser(token);
  if (authError || !authData.user) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401 });
  const db = supabaseAdmin();
  const { data: profile, error: profileError } = await db.from("staff_profiles").select("id,display_name,role,active").eq("id", authData.user.id).maybeSingle();
  if (profileError || !profile || !profile.active) return NextResponse.json({ error: "No active staff profile was found." }, { status: 403 });
  let ledger = db.from("payment_transactions").select("id,amount_pence,refunded_pence,status,reference,paid_at,staff_id").order("paid_at", { ascending: false });
  if (profile.role === "staff") ledger = ledger.eq("staff_id", profile.id);
  const { data: transactions, error } = await ledger;
  if (error) return NextResponse.json({ error: "Unable to load payment records." }, { status: 500 });
  const rows = transactions || []; const paid = rows.filter(x => x.status === "paid"); const today = new Date(); today.setHours(0,0,0,0);
  const net = (x: { amount_pence: number; refunded_pence: number }) => Math.max(0, x.amount_pence - (x.refunded_pence || 0));
  let scansQuery = db.from("qr_scans").select("id", { count: "exact", head: true });
  if (profile.role === "staff") scansQuery = scansQuery.eq("staff_id", profile.id);
  const { count: scanCount } = await scansQuery;
  let staffPerformance: { id: string; name: string; role: string; active: boolean; paidCount: number; netPence: number; scanCount: number }[] = [];
  if (profile.role === "owner" || profile.role === "admin") {
    const [{ data: staff }, { data: scanRows }] = await Promise.all([
      db.from("staff_profiles").select("id,display_name,role,active").order("display_name"),
      db.from("qr_scans").select("staff_id")
    ]);
    const byStaff = new Map<string, { paidCount: number; netPence: number }>();
    for (const t of rows) if (t.staff_id && t.status === "paid") { const m = byStaff.get(t.staff_id) || { paidCount: 0, netPence: 0 }; m.paidCount++; m.netPence += net(t); byStaff.set(t.staff_id, m); }
    const byScan = new Map<string, number>(); for (const scan of scanRows || []) if (scan.staff_id) byScan.set(scan.staff_id, (byScan.get(scan.staff_id) || 0) + 1);
    staffPerformance = (staff || []).map(s => ({ id: s.id, name: s.display_name, role: s.role, active: s.active, paidCount: byStaff.get(s.id)?.paidCount || 0, netPence: byStaff.get(s.id)?.netPence || 0, scanCount: byScan.get(s.id) || 0 }));
  }
  return NextResponse.json({
    profile: { display_name: profile.display_name, role: profile.role },
    metrics: { paidCount: paid.length, paidTotalPence: paid.reduce((s,x)=>s+net(x),0), todayTotalPence: paid.filter(x=>x.paid_at && new Date(x.paid_at)>=today).reduce((s,x)=>s+net(x),0), refundedPence: rows.reduce((s,x)=>s+(x.refunded_pence||0),0), scanCount: scanCount || 0 },
    staffPerformance,
    transactions: rows.slice(0,12).map(x=>({ id:x.id, amountPence:x.amount_pence, refundedPence:x.refunded_pence||0, status:x.status, reference:x.reference, paidAt:x.paid_at }))
  });
}
