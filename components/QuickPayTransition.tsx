"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { QuickPayMotionOverlay, type QuickPayMotionScene } from "@/components/QuickPayMotion";

function sceneForPath(pathname: string): QuickPayMotionScene {
  if (pathname.startsWith("/pay") || pathname.startsWith("/link") || pathname.startsWith("/success")) return "rush";
  if (pathname.startsWith("/staff") || pathname.startsWith("/business")) return "tide";
  return "tear";
}

function captionForPath(pathname: string) {
  if (pathname.startsWith("/pay") || pathname.startsWith("/link") || pathname.startsWith("/success")) return "A quicker route from customer to confirmed payment.";
  if (pathname.startsWith("/staff")) return "People, access and payment attribution in one place.";
  if (pathname.startsWith("/business")) return "Your merchant workspace, ready for the next move.";
  return "A new view of your business, revealed underneath.";
}

export default function QuickPayTransition() {
  const router = useRouter();
  const pathname = usePathname();
  const [scene, setScene] = useState<QuickPayMotionScene>("tear");
  const [caption, setCaption] = useState("A new view of your business, revealed underneath.");
  const [active, setActive] = useState(false);
  const timeout = useRef<number | null>(null);
  const navigationTimeout = useRef<number | null>(null);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest<HTMLAnchorElement>("a.qp-rocket-launch, a[data-qp-launch], a[data-qp-transition]");
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;

      let destination: URL;
      try { destination = new URL(anchor.href, window.location.href); } catch { return; }
      if (destination.origin !== window.location.origin || destination.pathname === pathname) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      event.preventDefault();
      event.stopPropagation();
      if (timeout.current) window.clearTimeout(timeout.current);
      if (navigationTimeout.current) window.clearTimeout(navigationTimeout.current);
      const nextScene = sceneForPath(destination.pathname);
      setScene(nextScene);
      setCaption(captionForPath(destination.pathname));
      setActive(true);
      navigationTimeout.current = window.setTimeout(() => {
        router.push(destination.pathname + destination.search + destination.hash);
      }, 35);
      timeout.current = window.setTimeout(() => setActive(false), nextScene === "tide" ? 1260 : 1160);
    };

    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      if (timeout.current) window.clearTimeout(timeout.current);
      if (navigationTimeout.current) window.clearTimeout(navigationTimeout.current);
    };
  }, [pathname, router]);

  return active ? <QuickPayMotionOverlay scene={scene} caption={caption}/> : null;
}
