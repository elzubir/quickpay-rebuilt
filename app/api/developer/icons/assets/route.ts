import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getQuickPayDeveloper } from "@/lib/developer-auth";
export const runtime = "nodejs";
export async function POST(request: Request) {
  const auth = await getQuickPayDeveloper(request);
  if (!auth.ok) return auth.error;
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error:"Choose an SVG, PNG or WebP icon." }, { status:400 });
    if (file.size < 1 || file.size > 512 * 1024) return NextResponse.json({ error:"Icons must be smaller than 512 KB." }, { status:413 });
    let body: Buffer, mime: string, ext: string;
    if (file.type === "image/svg+xml" || file.name.toLowerCase().endsWith(".svg")) {
      const svg = await file.text();
      if (svg.length > 512 * 1024 || !/<svg\b/i.test(svg) || /<\s*(script|foreignObject|iframe|image|use|audio|video)\b|\bon[a-z]+\s*=|javascript:|data:|https?:\/\/|xlink:href|\bhref\s*=|url\s*\(|@import|<\s*style\b/i.test(svg)) return NextResponse.json({ error:"This SVG contains unsupported or unsafe content. Upload a simple vector icon." }, { status:415 });
      body = Buffer.from(svg, "utf8"); mime = "image/svg+xml"; ext = "svg";
    } else {
      const bytes = Buffer.from(await file.arrayBuffer());
      const png = bytes.length >= 8 && bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
      const webp = bytes.length >= 12 && bytes.toString("ascii",0,4)==="RIFF" && bytes.toString("ascii",8,12)==="WEBP";
      if (file.type === "image/png" && png) { mime="image/png"; ext="png"; }
      else if (file.type === "image/webp" && webp) { mime="image/webp"; ext="webp"; }
      else return NextResponse.json({ error:"Use a valid SVG, PNG or WebP file." }, { status:415 });
      body = bytes;
    }
    const id = randomUUID();
    const path = "icons/" + id + "." + ext;
    const { error } = await auth.db.storage.from("quickpay-brand-assets").upload(path, body, { contentType:mime, cacheControl:"31536000", upsert:false });
    if (error) throw error;
    const { data } = auth.db.storage.from("quickpay-brand-assets").getPublicUrl(path);
    const { error:auditError } = await auth.db.from("quickpay_developer_audit").insert({ actor_user_id:auth.user.id, action:"icon_asset_uploaded", target:path, details:{ mime, bytes:body.length } });
    if (auditError) throw auditError;
    return NextResponse.json({ icon:{ id, name:file.name.replace(/\.[^.]+$/,"").slice(0,40) || "Custom icon", url:data.publicUrl } });
  } catch {
    return NextResponse.json({ error:"Icon upload failed. Check the site-editor storage setup." }, { status:503 });
  }
}
