"use client";

import { ArrowUpRight } from "lucide-react";
import QuickPayBrand from "@/components/QuickPayBrand";

type QuickPayPublicNavProps = {
  active?: "privacy";
};

export default function QuickPayPublicNav({ active }: QuickPayPublicNavProps) {
  return (
    <nav className="qpx-nav" aria-label="Main navigation">
      <QuickPayBrand />
      <div className="qpx-nav-actions">
        <a href="/business?mode=login" className="qpx-nav-login qp-rocket-launch">Login</a>
        <a href="/business?mode=signup" className="qpx-nav-signup qp-rocket-launch">Signup</a>
        <a href="/privacy" className="qpx-nav-privacy" aria-current={active === "privacy" ? "page" : undefined}>Privacy</a>
        <a href="/staff" className="qpx-nav-staff qp-rocket-launch">Staff Login <ArrowUpRight size={14} /></a>
      </div>
    </nav>
  );
}
