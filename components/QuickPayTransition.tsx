"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

function captionForPath(pathname: string) {
  if (pathname.startsWith("/pay") || pathname.startsWith("/link") || pathname.startsWith("/success")) {
    return "Opening your secure payment page";
  }
  if (pathname.startsWith("/business")) return "Opening your business workspace";
  if (pathname.startsWith("/staff")) return "Opening the staff portal";
  if (pathname.startsWith("/developer")) return "Opening QuickPay tools";
  return "Preparing your next view";
}

export default function QuickPayTransition() {
  const router = useRouter();
  const [active, setActive] = useState(false);
  const [caption, setCaption] = useState("Preparing QuickPay");
  const timeout = useRef<number | null>(null);
  const navigationTimeout = useRef<number | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        busy.current
      ) return;

      const target = event.target;
      if (!(target instanceof Element)) return;

      const anchor = target.closest<HTMLAnchorElement>(
        "a.qp-rocket-launch, a[data-qp-launch], a[data-qp-transition], a.qp5-primary, a.qp5-start, .qp5-header-actions a, .qp5-footer a, a.qp-brand-lockup"
      );
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download") || anchor.hasAttribute("data-no-qp-transition")) {
        return;
      }

      const href = anchor.getAttribute("href") ?? "";
      if (!href || href.startsWith("#") || /^(mailto:|tel:|javascript:)/i.test(href)) return;

      let destination: URL;
      try {
        destination = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }

      if (destination.origin !== window.location.origin) return;
      if (
        destination.pathname === window.location.pathname &&
        destination.search === window.location.search &&
        destination.hash === window.location.hash
      ) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      event.preventDefault();
      event.stopPropagation();
      busy.current = true;

      if (timeout.current !== null) window.clearTimeout(timeout.current);
      if (navigationTimeout.current !== null) window.clearTimeout(navigationTimeout.current);

      setCaption(captionForPath(destination.pathname));
      setActive(true);

      navigationTimeout.current = window.setTimeout(() => {
        router.push(destination.pathname + destination.search + destination.hash);
        navigationTimeout.current = null;
      }, 35);

      timeout.current = window.setTimeout(() => {
        setActive(false);
        busy.current = false;
        timeout.current = null;
      }, 780);
    };

    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      if (timeout.current !== null) window.clearTimeout(timeout.current);
      if (navigationTimeout.current !== null) window.clearTimeout(navigationTimeout.current);
      busy.current = false;
    };
  }, [router]);

  if (!active) return null;

  return (
    <div className="qpt-overlay" role="status" aria-live="polite" aria-label={caption}>
      <div className="qpt-orbit" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <div className="qpt-brand">
        <Image src="/quickpay-logo.webp" alt="QuickPay" width={200} height={150} priority sizes="220px" />
      </div>
      <p className="qpt-caption">{caption}</p>
      <div className="qpt-progress" aria-hidden="true"><span /></div>
    </div>
  );
}
