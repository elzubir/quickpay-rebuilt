/**
 * Resolve the canonical origin for auth callbacks and provider redirects.
 * Never derive trusted email links from an incoming Host or forwarded-host
 * header, because those headers may be controlled by the requester.
 */
export function getCanonicalAppOrigin(env = process.env) {
  const configured = env.NEXT_PUBLIC_APP_URL ||
    (env.VERCEL_URL ? `https://${env.VERCEL_URL}` : "");
  if (!configured) throw new Error("Set NEXT_PUBLIC_APP_URL or provide the Vercel deployment URL.");
  const url = new URL(configured);
  const localHost = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !localHost) {
    throw new Error("QuickPay's canonical app URL must use HTTPS.");
  }
  return url.origin;
}
