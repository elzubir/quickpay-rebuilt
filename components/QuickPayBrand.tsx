"use client";

import Link from "next/link";

type QuickPayBrandProps = {
  className?: string;
  href?: string;
  inverted?: boolean;
  compact?: boolean;
};

export default function QuickPayBrand({
  className = "",
  href = "/",
  inverted = false,
  compact = false,
}: QuickPayBrandProps) {
  return (
    <Link
      href={href}
      className={`qp-brand-lockup ${inverted ? "is-inverted" : ""} ${compact ? "is-compact" : ""} ${className}`.trim()}
      aria-label="QuickPay home"
    >
      <svg className="qp-brand-symbol" viewBox="0 0 48 48" aria-hidden="true">
        <rect x="1.5" y="1.5" width="45" height="45" rx="15" fill="currentColor" />
        <path d="M24 10.5a13.3 13.3 0 1 0 0 26.6 13.3 13.3 0 0 0 0-26.6Z" fill="none" stroke="#F5F4EE" strokeWidth="3.4" />
        <path d="m29.2 29.4 10 9.2m-10-9.2 9.2-1.3-1.4 9.1" fill="none" stroke="#C9FB69" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {!compact && <span className="qp-brand-word">Quick<span>Pay</span><i>.</i></span>}
    </Link>
  );
}
