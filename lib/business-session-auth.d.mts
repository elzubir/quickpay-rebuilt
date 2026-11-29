/**
 * Checks Supabase JWT AMR timestamps for a recent, non-refresh authentication.
 * Call only after Supabase Auth has validated the token.
 */
export function hasRecentAuthentication(token: string, nowMs?: number): boolean;
