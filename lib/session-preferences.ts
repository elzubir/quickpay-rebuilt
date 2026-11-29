"use client";

const LEGACY_PREFERENCE_PREFIX = "quickpay.auth.preference.v1:";
const TAB_PREFIX = "quickpay.auth.tab.v1:";

function safeStorage(storage: Storage, key: string, value?: string | null) {
  try {
    if (value === undefined) return storage.getItem(key);
    if (value === null) storage.removeItem(key);
    else storage.setItem(key, value);
  } catch { /* Browser privacy modes can disable storage. */ }
  return null;
}

function sessionKey(sessionId: string) {
  return sessionId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
}

/**
 * The database owns remember_device. Browser storage only retains a marker
 * for a non-remembered session inside the current tab, so a shared computer
 * is signed out when its tab session storage disappears.
 */
export function rememberBusinessSession(sessionId: string, remember: boolean) {
  const key = sessionKey(sessionId);
  if (!key) return;

  // Remove the old, non-authoritative local preference value from earlier app versions.
  safeStorage(localStorage, LEGACY_PREFERENCE_PREFIX + key, null);

  if (remember) safeStorage(sessionStorage, TAB_PREFIX + key, null);
  else safeStorage(sessionStorage, TAB_PREFIX + key, "active");
}

export function hasActiveTabSession(sessionId: string): boolean {
  const key = sessionKey(sessionId);
  if (!key) return false;
  return safeStorage(sessionStorage, TAB_PREFIX + key) === "active";
}

export function forgetBusinessSession(sessionId?: string) {
  if (!sessionId) return;
  const key = sessionKey(sessionId);
  safeStorage(localStorage, LEGACY_PREFERENCE_PREFIX + key, null);
  safeStorage(sessionStorage, TAB_PREFIX + key, null);
}

export function readJwtSessionId(token: string): string | null {
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - base64.length % 4) % 4);
    const claims = JSON.parse(atob(padded)) as { session_id?: unknown };
    return typeof claims.session_id === "string" ? claims.session_id : null;
  } catch { return null; }
}
