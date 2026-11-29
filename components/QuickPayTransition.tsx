"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Image from "next/image";

function captionForPath(pathname: string) {
  if (pathname.startsWith("/business/profile")) return "Opening your personal profile";
  if (pathname.startsWith("/business/dashboard")) return "Opening your business workspace";
  if (pathname.startsWith("/staff")) return "Opening the team portal";
  return "Preparing your next QuickPay view";
}

export default function QuickPayTransition() {
  const router = useRouter();
  const pathname = usePathname();
  const [active, setActive] = useState(false);
  const [caption, setCaption] = useState("Preparing QuickPay");
  const fallbackTimer = useRef<number | null>(null);
  const closeTimer = useRef<number | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    if (!active) return;
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => {
      setActive(false);
      busy.current = false;
      closeTimer.current = null;
    }, 120);
    return () => {
      if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    };
  }, [pathname, active]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
        busy.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) return;

      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest<HTMLAnchorElement>("a[data-qp-transition]");
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download") || anchor.hasAttribute("data-no-qp-transition")) return;

      const href = anchor.getAttribute("href") || "";
      if (!href || href.startsWith("#") || /^(mailto:|tel:|javascript:)/i.test(href)) return;

      let destination: URL;
      try { destination = new URL(anchor.href, window.location.href); }
      catch { return; }
      if (destination.origin !== window.location.origin) return;
      if (destination.pathname === window.location.pathname) return;

      event.preventDefault();
      busy.current = true;
      setCaption(captionForPath(destination.pathname));
      setActive(true);
      if (fallbackTimer.current !== null) window.clearTimeout(fallbackTimer.current);
      router.push(destination.pathname + destination.search + destination.hash);

      // Navigation normally clears the transition through usePathname. Keep a
      // short failsafe so a blocked navigation never leaves a screen overlay.
      fallbackTimer.current = window.setTimeout(() => {
        setActive(false);
        busy.current = false;
        fallbackTimer.current = null;
      }, 620);
    };

    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      if (fallbackTimer.current !== null) window.clearTimeout(fallbackTimer.current);
      if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
      busy.current = false;
    };
  }, [router]);

  if (!active) return null;
  return (
    <div className="qpt-overlay" role="status" aria-live="polite" aria-label={caption}>
      <div className="qpt-orbit" aria-hidden="true"><i/><i/><i/></div>
      <div className="qpt-brand">
        <Image src="/quickpay-logo.webp" alt="QuickPay" width={200} height={150} priority sizes="220px"/>
      </div>
      <p className="qpt-caption">{caption}</p>
      <div className="qpt-progress" aria-hidden="true"><span/></div>
    </div>
  );
}
