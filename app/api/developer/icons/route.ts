import { NextResponse } from "next/server";
import { getQuickPayDeveloper } from "@/lib/developer-auth";
export const runtime = "nodejs";
const defaultIcons = { globals: { workspace: { type:"custom", value:"quickpay-workspace" }, protected: { type:"custom", value:"quickpay-protected" }, verified: { type:"custom", value:"quickpay-verified" } }, placements: {}, custom: [ { id:"quickpay-workspace", name:"Workspace", url:"/icons/quickpay-workspace.svg" }, { id:"quickpay-protected", name:"Protected", url:"/icons/quickpay-protected.svg" }, { id:"quickpay-verified", name:"Verified", url:"/icons/quickpay-verified.svg" } ] };
const allowedLucide = new Set(["Activity","AlertCircle","ArrowDown","ArrowLeft","ArrowRight","ArrowUp","BadgeCheck","Banknote","Bell","BookOpen","BriefcaseBusiness","Building2","CalendarDays","ChartNoAxesCombined","Check","CheckCircle2","ChevronDown","CircleHelp","ClipboardList","Clock","CreditCard","FileText","Fingerprint","Globe","Grid2X2","HandCoins","House","KeyRound","LayoutDashboard","Link2","LockKeyhole","Mail","MapPin","Menu","MessageSquare","Monitor","Package","PanelLeft","PanelsTopLeft","Pencil","Plus","QrCode","Receipt","Search","Settings","Settings2","Shield","ShieldCheck","Sparkles","Star","Store","Trash2","User","UserCheck","UserRound","Users","Wallet","WalletCards","X"]);
function cleanChoice(value: unknown) {
  if (!value || typeof value !== "object") throw new Error("An icon assignment is invalid.");
  const item = value as Record<string, unknown>;
  if (item.type === "hidden") return { type: "hidden" as const };
  if (item.type === "lucide" && typeof item.value === "string" && allowedLucide.has(item.value)) return { type: "lucide" as const, value: item.value };
  if (item.type === "custom" && typeof item.value === "string" && /^[a-z0-9-]{8,50}$/.test(item.value)) return { type: "custom" as const, value: item.value };
  throw new Error("Choose a supported default or uploaded icon.");
}
function validate(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Invalid icon settings.");
  const body = input as Record<string, unknown>;
  const cleanMap = (value: unknown): Record<string, ReturnType<typeof cleanChoice>> => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length > 100) throw new Error("There are too many icon assignments.");
    return Object.fromEntries(entries.map(([key, choice]) => {
      if (!/^[a-z0-9._:-]{1,90}$/i.test(key)) throw new Error("An icon location is invalid.");
      return [key, cleanChoice(choice)];
    }));
  };
  if (!Array.isArray(body.custom) || body.custom.length > 60) throw new Error("You can save up to 60 custom icons.");
  const custom = body.custom.map(value => {
    if (!value || typeof value !== "object") throw new Error("A custom icon is invalid.");
    const item = value as Record<string, unknown>;
    const id = typeof item.id === "string" ? item.id : "";
    const name = typeof item.name === "string" ? item.name.trim().slice(0, 40) : "";
    const url = typeof item.url === "string" ? item.url : "";
    const builtIn = id === "quickpay-workspace" && url === "/icons/quickpay-workspace.svg" || id === "quickpay-protected" && url === "/icons/quickpay-protected.svg" || id === "quickpay-verified" && url === "/icons/quickpay-verified.svg";
    const uploaded = /^https:\/\/.+\/storage\/v1\/object\/public\/quickpay-brand-assets\/icons\/[a-z0-9-]+\.(svg|png|webp)$/.test(url);
    if (!/^[a-z0-9-]{8,50}$/.test(id) || !name || (!builtIn && !uploaded)) throw new Error("A custom icon must be uploaded through this editor.");
    return { id, name, url };
  });
  const ids = new Set(custom.map(item => item.id));
  const globals = cleanMap(body.globals), placements = cleanMap(body.placements);
  for (const choice of [...Object.values(globals), ...Object.values(placements)]) if (choice.type === "custom" && !ids.has(choice.value || "")) throw new Error("An assigned custom icon is missing. Replace the assignment before saving.");
  return { globals, placements, custom };
}
export async function GET(request: Request) {
  const auth = await getQuickPayDeveloper(request);
  if (!auth.ok) return auth.error;
  const { data, error } = await auth.db.from("quickpay_site_content").select("content").eq("content_key","public_site").maybeSingle();
  if (error) return NextResponse.json({ error: "Icon settings are unavailable." }, { status: 503 });
  const content = data?.content as Record<string, unknown> | null;
  return NextResponse.json({ icons: content?.iconSettings || defaultIcons });
}
export async function PUT(request: Request) {
  const auth = await getQuickPayDeveloper(request);
  if (!auth.ok) return auth.error;
  try {
    const icons = validate(await request.json());
    const { data, error } = await auth.db.from("quickpay_site_content").select("content").eq("content_key","public_site").maybeSingle();
    if (error) throw error;
    const previousContent = (data?.content || {}) as Record<string, unknown>;
    const previousIcons = previousContent.iconSettings as { custom?: Array<{ id:string; url:string }> } | undefined;
    const content = { ...previousContent, iconSettings: icons };
    const now = new Date().toISOString();
    const { error: saveError } = await auth.db.from("quickpay_site_content").upsert({ content_key:"public_site", content, updated_by:auth.user.id, updated_at:now }, { onConflict:"content_key" });
    if (saveError) throw saveError;
    const { error: auditError } = await auth.db.from("quickpay_developer_audit").insert({ actor_user_id:auth.user.id, action:"site_icons_updated", target:"icon_settings", details:{ customCount:icons.custom.length, globalCount:Object.keys(icons.globals).length, placementCount:Object.keys(icons.placements).length } });
    if (auditError) throw auditError;
    const retained = new Set(icons.custom.map(item => item.id));
    const removedPaths = (previousIcons?.custom || []).filter(item => !retained.has(item.id)).map(item => { const marker = "/quickpay-brand-assets/"; const at = item.url.indexOf(marker); return at >= 0 ? item.url.slice(at + marker.length) : ""; }).filter(Boolean);
    if (removedPaths.length) await auth.db.storage.from("quickpay-brand-assets").remove(removedPaths);
    return NextResponse.json({ ok:true, icons, updatedAt:now });
  } catch (error) {
    return NextResponse.json({ error:error instanceof Error ? error.message : "Could not save icon settings." }, { status:400 });
  }
}
