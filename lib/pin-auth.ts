import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

function secret() {
  const value = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!value) throw new Error("Server authentication is not configured.");
  return value;
}

export function hashPin(pin: string) {
  const salt = randomBytes(16).toString("base64url");
  const hash = scryptSync(pin, salt, 64).toString("base64url");
  return `scrypt:${salt}:${hash}`;
}

export function verifyPin(pin: string, stored: string | null | undefined) {
  if (!stored) return false;
  const [algorithm, salt, expected] = stored.split(":");
  if (algorithm !== "scrypt" || !salt || !expected) return false;
  try {
    const actual = scryptSync(pin, salt, 64);
    const wanted = Buffer.from(expected, "base64url");
    return actual.length === wanted.length && timingSafeEqual(actual, wanted);
  } catch { return false; }
}

export function createPinSession(profileId: string, pinUpdatedAt: string | null = null) {
  const payload = Buffer.from(JSON.stringify({
    sub: profileId,
    pinUpdatedAt,
    exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60
  })).toString("base64url");
  const signature = createHmac("sha256", secret()).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function verifyPinSession(token: string) {
  try {
    const [payload, signature] = token.split(".");
    if (!payload || !signature) return null;
    const expected = createHmac("sha256", secret()).update(payload).digest();
    const actual = Buffer.from(signature, "base64url");
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      sub?: string; pinUpdatedAt?: string | null; exp?: number
    };
    if (!decoded.sub || !decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return { id: decoded.sub, pinUpdatedAt: decoded.pinUpdatedAt ?? null };
  } catch { return null; }
}

export function digestPin(pin: string) {
  return createHmac("sha256", secret()).update("quickpay-pin:" + pin).digest("hex");
}

export function digestIp(ip: string) {
  return createHmac("sha256", secret()).update(ip).digest("hex");
}
