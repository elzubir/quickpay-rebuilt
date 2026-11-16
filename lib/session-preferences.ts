"use client";

const PREFERENCE_PREFIX = "quickpay.auth.preference.v1:";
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

export function rememberBusinessSession(sessionId: string, remember: boolean) {
  const key = sessionKey(sessionId);
  if (!key) return;
  if (remember) {
    safeStorage(localStorage, PREFERENCE_PREFIX + key, "remember");
    safeStorage(sessionStorage, TAB_PREFIX + key, null);
  } else {
    safeStorage(localStorage, PREFERENCE_PREFIX + key, "tab");
    safeStorage(sessionStorage, TAB_PREFIX + key, "active");
  }
}

export function allowBusinessSession(sessionId: string): boolean {
  const key = sessionKey(sessionId);
  if (!key) return false;
  const preference = safeStorage(localStorage, PREFERENCE_PREFIX + key);
  if (preference === "remember") return true;
  if (preference === "tab") return safeStorage(sessionStorage, TAB_PREFIX + key) === "active";
  // Existing sessions from before the remembered-device setting are kept once as remembered.
  rememberBusinessSession(sessionId, true);
  return true;
}

export function isRememberedBusinessSession(sessionId: string): boolean {
  const key = sessionKey(sessionId);
  if (!key) return false;
  return safeStorage(localStorage, PREFERENCE_PREFIX + key) !== "tab";
}

export function forgetBusinessSession(sessionId?: string) {
  if (!sessionId) return;
  const key = sessionKey(sessionId);
  safeStorage(localStorage, PREFERENCE_PREFIX + key, null);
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
