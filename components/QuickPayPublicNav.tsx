"use client";

import { ArrowUpRight } from "lucide-react";
import QuickPayBrand from "@/components/QuickPayBrand";

type QuickPayPublicNavProps = {
  active?: "privacy" | "terms" | "contact" | "help" | "staff";
};

export default function QuickPayPublicNav({ active }: QuickPayPublicNavProps) {
  const link = (href: string, label: string, key: QuickPayPublicNavProps["active"]) => {
    const current = key !== undefined && active === key;
    return <a href={href} aria-current={current ? "page" : undefined} className={current ? "is-active" : undefined}>{label}</a>;
  };

  return (
    <header className="qpi-nav-wrap">
      <div className="qpi-nav">
        <QuickPayBrand href="/" />
        <nav aria-label="Main navigation">
          {link("/#product", "Product", undefined)}
          {link("/#workflow", "How it works", undefined)}
          {link("/help", "Help", "help")}
          {link("/staff", "Staff access", "staff")}
        </nav>
        <div className="qpi-nav-actions">
          <a href="/business?mode=login" className="qpi-nav-login qp-rocket-launch">Sign in</a>
          <a href="/business?mode=signup" className="qpi-nav-signup qp-rocket-launch">Create workspace <ArrowUpRight size={14}/></a>
        </div>
      </div>
    </header>
  );
}
