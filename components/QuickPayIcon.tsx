"use client";
import { useEffect, useState } from "react";
import * as Lucide from "lucide-react";
import type { LucideIcon } from "lucide-react";

type IconChoice = { type: "lucide" | "custom" | "hidden"; value?: string };
type CustomIcon = { id: string; name: string; url: string };
type IconSettings = { globals: Record<string, IconChoice>; placements: Record<string, IconChoice>; custom: CustomIcon[] };
const empty: IconSettings = { globals: {}, placements: {}, custom: [] };
let cached: Promise<IconSettings> | null = null;
function loadSettings() {
  if (!cached) cached = fetch("/api/site/icons", { cache: "no-store" }).then(async r => {
    if (!r.ok) return empty;
    const d = await r.json();
    return d.icons && typeof d.icons === "object" ? { ...empty, ...d.icons } : empty;
  }).catch(() => empty);
  return cached;
}
export function refreshQuickPayIcons() { cached = null; if (typeof window !== "undefined") window.dispatchEvent(new Event("quickpay-icons-updated")); }
function resolveLucide(name?: string): LucideIcon | null {
  if (!name) return null;
  const candidate = (Lucide as unknown as Record<string, unknown>)[name];
  return candidate && (typeof candidate === "function" || typeof candidate === "object") ? candidate as LucideIcon : null;
}
export default function QuickPayIcon({ name, placement, fallback, size = 18, className, strokeWidth = 2 }: {
  name: string; placement?: string; fallback?: LucideIcon | string; size?: number; className?: string; strokeWidth?: number;
}) {
  const [settings, setSettings] = useState<IconSettings>(empty);
  useEffect(() => {
    let active = true;
    const refresh = () => { void loadSettings().then(value => { if (active) setSettings(value); }); };
    void loadSettings().then(value => { if (active) setSettings(value); });
    window.addEventListener("quickpay-icons-updated", refresh);
    return () => { active = false; window.removeEventListener("quickpay-icons-updated", refresh); };
  }, []);
  const choice = (placement && settings.placements[placement]) || settings.globals[name];
  if (choice?.type === "hidden") return null;
  if (choice?.type === "custom") {
    const custom = settings.custom.find(item => item.id === choice.value);
    if (custom) return <img src={custom.url} alt="" aria-hidden="true" width={size} height={size} className={className} style={{ width: size, height: size, objectFit: "contain" }}/>;
  }
  const Icon = choice?.type === "lucide" ? resolveLucide(choice.value) : typeof fallback === "string" ? resolveLucide(fallback) : fallback;
  if (!Icon) return null;
  return <Icon size={size} className={className} strokeWidth={strokeWidth}/>;
}
