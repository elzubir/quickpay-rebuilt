export const dynamic = "force-dynamic";
export const revalidate = 0;

type PublicClientConfig = {
  url: string;
  key: string;
};

export async function GET() {
  // NEXT_PUBLIC_* values are normally inlined into the browser bundle at build
  // time. This endpoint also supplies them at request time so a deployment can
  // use the environment attached to its actual Vercel environment.
  const config: PublicClientConfig = {
    url: (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "").trim(),
    key: (
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.SUPABASE_ANON_KEY ||
      ""
    ).trim(),
  };

  const value = JSON.stringify(config).replace(/</g, "\\u003c");
  return new Response(`window.__QUICKPAY_PUBLIC_CONFIG__ = ${value};`, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "same-origin",
    },
  });
}
