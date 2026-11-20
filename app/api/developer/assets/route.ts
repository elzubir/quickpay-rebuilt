import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getQuickPayDeveloper } from "@/lib/developer-auth";

export const runtime = "nodejs";
const mimeToExt: Record<string,string> = { "image/png":"png", "image/jpeg":"jpg", "image/webp":"webp" };
export async function POST(request: Request) {
  const auth = await getQuickPayDeveloper(request);
  if (!auth.ok) return auth.error;
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "Choose an image file." }, { status: 400 });
    const ext = mimeToExt[file.type];
    if (!ext) return NextResponse.json({ error: "Use PNG, JPG or WebP images." }, { status: 415 });
    if (file.size < 1 || file.size > 4 * 1024 * 1024) return NextResponse.json({ error: "Images must be smaller than 4 MB." }, { status: 413 });
    const signature = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const isPng = signature.length >= 8 && [137,80,78,71,13,10,26,10].every((byte, index) => signature[index] === byte);
    const isJpeg = signature.length >= 3 && signature[0] === 0xff && signature[1] === 0xd8 && signature[2] === 0xff;
    const isWebp = signature.length >= 12 && String.fromCharCode(...signature.slice(0, 4)) === "RIFF" && String.fromCharCode(...signature.slice(8, 12)) === "WEBP";
    if ((file.type === "image/png" && !isPng) || (file.type === "image/jpeg" && !isJpeg) || (file.type === "image/webp" && !isWebp)) return NextResponse.json({ error: "The uploaded file contents do not match the selected image format." }, { status: 415 });
    const path = "brand/" + randomUUID() + "." + ext;
    const { error } = await auth.db.storage.from("quickpay-brand-assets").upload(path, file, { contentType: file.type, cacheControl: "31536000", upsert: false });
    if (error) throw error;
    const { data } = auth.db.storage.from("quickpay-brand-assets").getPublicUrl(path);
    const { error: auditError } = await auth.db.from("quickpay_developer_audit").insert({ actor_user_id: auth.user.id, action: "brand_asset_uploaded", target: path, details: { mime: file.type, bytes: file.size } });
    if (auditError) throw auditError;
    return NextResponse.json({ url: data.publicUrl });
  } catch {
    return NextResponse.json({ error: "Image upload failed. Confirm the site-editor migration has been applied." }, { status: 503 });
  }
}
