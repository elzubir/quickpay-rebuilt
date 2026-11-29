const RECENT_AUTH_METHODS = new Set([
  "password",
  "otp",
  "totp",
  "oauth",
  "sso/saml",
  "magiclink",
  "email/signup",
  "invite",
  "recovery"
]);

const MAX_AUTH_AGE_SECONDS = 10 * 60;

/**
 * Supabase access tokens expose the authentication time through the AMR
 * (Authentication Methods Reference) entries. `auth_time` is not a standard
 * Supabase access-token claim, so checking it would reject every normal login.
 *
 * Call only after the token has been validated by Supabase Auth (getUser).
 */
export function hasRecentAuthentication(token, nowMs = Date.now()) {
  try {
    const segment = token.split(".")[1];
    if (!segment) return false;

    const payload = JSON.parse(Buffer.from(segment, "base64url").toString("utf8"));
    if (!Array.isArray(payload.amr)) return false;

    const nowSeconds = nowMs / 1000;
    return payload.amr.some((entry) => {
      if (!entry || typeof entry !== "object") return false;
      if (!RECENT_AUTH_METHODS.has(entry.method)) return false;

      const timestamp = Number(entry.timestamp);
      const ageSeconds = nowSeconds - timestamp;
      return Number.isFinite(timestamp) &&
        ageSeconds >= 0 &&
        ageSeconds <= MAX_AUTH_AGE_SECONDS;
    });
  } catch {
    return false;
  }
}
