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
      {active === "privacy" ? (
        <div className="qpx-nav-actions">
          <a href="/business?mode=login" className="qpx-nav-login qp-rocket-launch">Log in</a>
          <a href="/business?mode=signup" className="qpx-nav-signup qp-rocket-launch">Create workspace</a>
          <a href="/staff" className="qpx-nav-staff qp-rocket-launch">Staff access <ArrowUpRight size={14} /></a>
        </div>
      ) : (
        <>
          <div className="qpx-nav-links">
            <a href="/#flow">How it works</a>
            <a href="/#workspace">Business tools</a>
            <a href="/staff">Staff access</a>
          </div>
          <div className="qpx-nav-actions">
            <a href="/business?mode=login" className="qpx-nav-login qp-rocket-launch">Log in</a>
            <a href="/business?mode=signup" className="qpx-nav-signup qp-rocket-launch">Create workspace <ArrowUpRight size={14}/></a>
          </div>
        </>
      )}
    </nav>
  );
}
