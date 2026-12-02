import { NextResponse } from "next/server";
import { getQuickPayDeveloper } from "@/lib/developer-auth";
import { hasAccessibleContrastOnWhite } from "@/lib/color-contrast.mjs";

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
  journeyHeadingLine1: "One journey.",
  journeyHeadingLine2: "Three clear parts.",
  journeyDescription: "The tools around a payment should help a business understand who served the customer, which route they used and where the record belongs.",
  workspaceHeadingLine1: "Less hunting.",
  workspaceHeadingLine2: "More control.",
  workspaceDescription: "Instead of scattering everyday admin across separate tools, QuickPay brings the main jobs into a single business view.",
  tapHeadingLine1: "Contactless is",
  tapHeadingLine2: "the next step.",
  tapDescription: "Tap to Pay is planned for a dedicated QuickPay mobile app, so an eligible phone can become the contactless acceptance device. It is not available in this web workspace yet.",
  finalHeadingLine1: "A better organised",
  finalHeadingLine2: "way to run payments.",
  finalDescription: "Build the business workspace first. Payment acceptance features should only be switched on once their provider setup and full payment flow are ready.",
  journeySteps: [
    { title: "Set up the business", description: "Keep business details, branches and people under one owner-controlled workspace." },
    { title: "Prepare each route", description: "Give team members individual QR profiles. Mobile contactless acceptance is still being built." },
    { title: "Review the record", description: "See business activity with staff attribution and the relevant operational context." }
  ],
  sections: [
    { id: "people", title: "Know who has access.", description: "Manage staff access and connect each profile to its assigned QR destination.", enabled: true },
    { id: "records", title: "Keep activity together.", description: "Review transactions, refunds and operational changes in context.", enabled: true },
    { id: "tools", title: "Organise the details.", description: "Keep products, payment links, locations and reports within reach.", enabled: true }
  ]
};
const textFields = ["brandName","heroEyebrow","heroTitleLine1","heroTitleLine2","heroDescription","primaryCta","secondaryCta","footerDescription","announcement","journeyHeadingLine1","journeyHeadingLine2","journeyDescription","workspaceHeadingLine1","workspaceHeadingLine2","workspaceDescription","tapHeadingLine1","tapHeadingLine2","tapDescription","finalHeadingLine1","finalHeadingLine2","finalDescription"] as const;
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
    if (key === "primaryColor" && !hasAccessibleContrastOnWhite(value)) throw new Error("Choose a darker primary colour with at least 4.5:1 contrast against white.");
    result[key] = value;
  }
  if ("journeySteps" in body) {
    if (!Array.isArray(body.journeySteps) || body.journeySteps.length > 6) throw new Error("Add no more than six journey steps.");
    result.journeySteps = body.journeySteps.map((item, index) => { if (!item || typeof item !== "object") throw new Error("A journey step is invalid."); const step = item as Record<string, unknown>; return { title: cleanText(step.title, 120), description: cleanText(step.description, 500) }; });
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
  const content = { ...defaults, ...(data?.content || {}) };
  if (!hasAccessibleContrastOnWhite(content.primaryColor)) content.primaryColor = defaults.primaryColor;
  if (typeof content.accentColor !== "string" || !/^#[0-9a-fA-F]{6}$/.test(content.accentColor)) content.accentColor = defaults.accentColor;
  return NextResponse.json({ content, updatedAt: data?.updated_at || null });
}
export async function PUT(request: Request) {
  const auth = await getQuickPayDeveloper(request);
  if (!auth.ok) return auth.error;
  try {
    const validated = validate(await request.json());
    const { data: existing } = await auth.db.from("quickpay_site_content").select("content").eq("content_key","public_site").maybeSingle();
    const existingContent = (existing?.content || {}) as Record<string, unknown>;
    const content = { ...validated, ...(existingContent.iconSettings ? { iconSettings: existingContent.iconSettings } : {}) };
    const now = new Date().toISOString();
    const { error } = await auth.db.from("quickpay_site_content").upsert({ content_key: "public_site", content, updated_by: auth.user.id, updated_at: now }, { onConflict: "content_key" });
    if (error) throw error;
    const { error: auditError } = await auth.db.from("quickpay_developer_audit").insert({ actor_user_id: auth.user.id, action: "site_content_updated", target: "public_site", details: { fields: Object.keys(content) } });
    if (auditError) throw auditError;
    return NextResponse.json({ ok: true, content, updatedAt: now });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not save website settings." }, { status: 400 });
  }
}
