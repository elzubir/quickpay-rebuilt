import { createHash } from "node:crypto";

export const BUSINESS_IDLE_REMEMBERED_MS = 14 * 24 * 60 * 60 * 1000;
export const BUSINESS_ABSOLUTE_REMEMBERED_MS = 30 * 24 * 60 * 60 * 1000;
export const BUSINESS_IDLE_SHORT_MS = 8 * 60 * 60 * 1000;
export const BUSINESS_ABSOLUTE_SHORT_MS = 12 * 60 * 60 * 1000;
export const STAFF_IDLE_REMEMBERED_MS = 14 * 24 * 60 * 60 * 1000;
export const STAFF_ABSOLUTE_REMEMBERED_MS = 30 * 24 * 60 * 60 * 1000;
export const STAFF_IDLE_SHORT_MS = 8 * 60 * 60 * 1000;
export const STAFF_ABSOLUTE_SHORT_MS = 12 * 60 * 60 * 1000;

export function readJwtClaims(token: string): Record<string, unknown> | null {
  try {
    const part = token.split(".")[1];
    if (!part) return null;
    return JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function getSessionIdFromJwt(token: string): string | null {
  const claims = readJwtClaims(token);
  return typeof claims?.session_id === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(claims.session_id)
    ? claims.session_id
    : null;
}

export function hashUserAgent(value: string): string {
  return createHash("sha256").update(value.slice(0, 512)).digest("hex");
}

export function describeDevice(userAgent: string): string {
  const ua = userAgent.toLowerCase();
  const browser = ua.includes("edg/") ? "Edge"
    : ua.includes("opr/") || ua.includes("opera") ? "Opera"
    : ua.includes("firefox/") ? "Firefox"
    : ua.includes("chrome/") && !ua.includes("chromium") ? "Chrome"
    : ua.includes("safari/") && !ua.includes("chrome/") ? "Safari"
    : ua.includes("curl/") ? "API client"
    : "Browser";
  const os = ua.includes("windows") ? "Windows"
    : ua.includes("iphone") || ua.includes("ipad") ? "iOS"
    : ua.includes("android") ? "Android"
    : ua.includes("mac os") || ua.includes("macintosh") ? "macOS"
    : ua.includes("linux") ? "Linux"
    : "device";
  return `${browser} on ${os}`;
}
