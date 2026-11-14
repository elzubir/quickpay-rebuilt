"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { usePathname, useRouter } from "next/navigation";

type Phase = "idle" | "launch" | "arrival";

export default function QuickPayTransition() {
  const router = useRouter();
  const pathname = usePathname();
  const [phase, setPhase] = useState<Phase>("idle");
  const [origin, setOrigin] = useState({ x: 0, y: 0 });
  const lastPath = useRef(pathname);
  const launchTimer = useRef<number | null>(null);
  const arrivalTimer = useRef<number | null>(null);

  useEffect(() => {
    if (lastPath.current !== pathname && phase === "launch") {
      lastPath.current = pathname;
      if (launchTimer.current) window.clearTimeout(launchTimer.current);
      setPhase("arrival");
      arrivalTimer.current = window.setTimeout(() => setPhase("idle"), 560);
    } else {
      lastPath.current = pathname;
    }
  }, [pathname, phase]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const source = event.target;
      if (!(source instanceof HTMLElement)) return;
      const anchor = source.closest<HTMLAnchorElement>("a.qp-rocket-launch, a[data-qp-launch]");
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;

      let destination: URL;
      try { destination = new URL(anchor.href, window.location.href); } catch { return; }
      if (destination.origin !== window.location.origin || destination.pathname === pathname) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      event.preventDefault();
      event.stopPropagation();
      const rect = anchor.getBoundingClientRect();
      setOrigin({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
      setPhase("launch");
      launchTimer.current = window.setTimeout(() => {
        router.push(destination.pathname + destination.search + destination.hash);
      }, 760);
    };

    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      if (launchTimer.current) window.clearTimeout(launchTimer.current);
      if (arrivalTimer.current) window.clearTimeout(arrivalTimer.current);
    };
  }, [pathname, router]);

  if (phase === "idle") return null;
  return (
    <div className={`qp-route-transition qp-route-transition--${phase}`} style={{ "--qp-origin-x": `${origin.x}px`, "--qp-origin-y": `${origin.y}px` } as CSSProperties} aria-hidden="true">
      <div className="qp-transition-grid" />
      <div className="qp-transition-glow" />
      <div className="qp-transition-rocket">
        <svg viewBox="0 0 88 88" role="presentation">
          <path d="M62 9c-17 2-31 12-40 29l-2 16 16-2C53 43 64 29 66 12Z" fill="#C9FB69" />
          <path d="M43 34c5-8 12-13 21-16" fill="none" stroke="#0A1420" strokeWidth="4" strokeLinecap="round" />
          <circle cx="47" cy="39" r="6" fill="#0A1420" />
          <path d="m21 54-9 19 19-9m2-2 9 13 4-19" fill="#F5F4EE" />
          <path d="m20 53-8 20 18-9" fill="#FF9D68" />
          <path d="M37 66c-2 7-1 12 4 17 1-7 4-12 9-16" fill="#FF9D68" />
        </svg>
      </div>
      <div className="qp-transition-copy"><span>QUICKPAY / MOVING YOU FORWARD</span><strong>{phase === "launch" ? "Workspace, incoming." : "You’re in."}</strong></div>
    </div>
  );
}
