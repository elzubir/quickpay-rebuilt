import { NextResponse } from "next/server";
import { getQuickPayDeveloper } from "@/lib/developer-auth";

export const runtime = "nodejs";
const defaults = {
  brandName: "QuickPay",
  logoUrl: "",
  primaryColor: "#176B58",
  accentColor: "#D9E8DF",
  heroEyebrow: "BUSINESS PAYMENTS",
  heroTitleLine1: "Know the person.",
  heroTitleLine2: "Know the payment.",
  heroDescription: "Bring staff QR profiles, business activity and payment records into one organised workspace.",
  primaryCta: "Create a workspace",
  secondaryCta: "Explore the workspace",
  footerDescription: "Tools for the people and records behind every payment.",
  announcement: "",
  sections: [
    { id: "people", title: "Know who has access.", description: "Manage staff access and connect each profile to its assigned QR destination.", enabled: true },
    { id: "records", title: "Keep activity together.", description: "Review transactions, refunds and operational changes in context.", enabled: true },
    { id: "tools", title: "Organise the details.", description: "Keep products, payment links, locations and reports within reach.", enabled: true }
  ]
};
const textFields = ["brandName","heroEyebrow","heroTitleLine1","heroTitleLine2","heroDescription","primaryCta","secondaryCta","footerDescription","announcement"] as const;
function cleanText(value: unknown, max: number) { return typeof value === "string" ? value.trim().slice(0, max) : ""; }
function validate(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Invalid website content.");
  const body = input as Record<string, unknown>;
  const result: Record<string, unknown> = { ...defaults };
  for (const key of textFields) if (key in body) {
    const max = key === "heroDescription" || key === "footerDescription" ? 500 : key === "announcement" ? 220 : 120;
    result[key] = cleanText(body[key], max);
  }
  if ("logoUrl" in body) {
    const url = cleanText(body.logoUrl, 1000);
    if (url && (!url.startsWith("https://") || !url.includes("/storage/v1/object/public/quickpay-brand-assets/"))) throw new Error("Choose a logo uploaded through this editor.");
    result.logoUrl = url;
  }
  for (const key of ["primaryColor","accentColor"] as const) if (key in body) {
    const value = cleanText(body[key], 7);
    if (!/^#[0-9a-fA-F]{6}$/.test(value)) throw new Error("Enter valid six-digit hex colours.");
    result[key] = value;
  }
  if ("sections" in body) {
    if (!Array.isArray(body.sections) || body.sections.length > 8) throw new Error("Add no more than eight homepage sections.");
    result.sections = body.sections.map((item, index) => {
      if (!item || typeof item !== "object") throw new Error("A section is invalid.");
      const section = item as Record<string, unknown>;
      return { id: cleanText(section.id, 40) || "section-" + index, title: cleanText(section.title, 120), description: cleanText(section.description, 500), enabled: section.enabled !== false };
    });
  }
  return result;
}

export async function GET(request: Request) {
  const auth = await getQuickPayDeveloper(request);
  if (!auth.ok) return auth.error;
  const { data, error } = await auth.db.from("quickpay_site_content").select("content,updated_at").eq("content_key","public_site").maybeSingle();
  if (error) return NextResponse.json({ error: "Website settings are not available. Apply the site-editor database migration first." }, { status: 503 });
  return NextResponse.json({ content: { ...defaults, ...(data?.content || {}) }, updatedAt: data?.updated_at || null });
}
export async function PUT(request: Request) {
  const auth = await getQuickPayDeveloper(request);
  if (!auth.ok) return auth.error;
  try {
    const content = validate(await request.json());
    const now = new Date().toISOString();
    const { error } = await auth.db.from("quickpay_site_content").upsert({ content_key: "public_site", content, updated_by: auth.user.id, updated_at: now }, { onConflict: "content_key" });
    if (error) throw error;
    await auth.db.from("quickpay_developer_audit").insert({ actor_user_id: auth.user.id, action: "site_content_updated", target: "public_site", details: { fields: Object.keys(content) } });
    return NextResponse.json({ ok: true, content, updatedAt: now });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not save website settings." }, { status: 400 });
  }
}
