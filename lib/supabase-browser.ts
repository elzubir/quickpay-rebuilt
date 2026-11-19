"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

type QuickPayPublicConfig = {
  url?: string;
  key?: string;
};

declare global {
  interface Window {
    __QUICKPAY_PUBLIC_CONFIG__?: QuickPayPublicConfig;
  }
}

let client: SupabaseClient | null = null;

export function getSupabaseBrowserClient() {
  // Prefer the request-time config loaded before hydration. The process.env
  // values remain a useful fallback for local builds and correctly configured
  // production builds.
  const runtimeConfig = typeof window !== "undefined"
    ? window.__QUICKPAY_PUBLIC_CONFIG__
    : undefined;
  const url = runtimeConfig?.url?.trim() || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = runtimeConfig?.key?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error(
      "QuickPay sign-in could not load its Supabase configuration. The deployment is missing the public Supabase URL or publishable key at runtime. Check the environment attached to this deployment and redeploy."
    );
  }

  if (!client) {
    client = createBrowserClient(url, key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: "pkce"
      },
      cookieOptions: {
        path: "/",
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        maxAge: 60 * 60 * 24 * 30
      }
    });
  }
  return client;
}
