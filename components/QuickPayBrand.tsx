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
      <svg className="qp-brand-symbol" viewBox="0 0 48 48" role="img" aria-hidden="true">
        <rect x="1" y="1" width="46" height="46" rx="15" fill="currentColor" />
        <circle cx="21.5" cy="21.5" r="12" fill="none" stroke="#F5FAF3" strokeWidth="4.1" />
        <path d="M29.8 29.8 39 39" fill="none" stroke="#D8FF5B" strokeWidth="5" strokeLinecap="round" />
        <path d="M31.4 11.9h6.7v6.7" fill="none" stroke="#D8FF5B" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {!compact && <span className="qp-brand-word">Quick<span>Pay</span><i>.</i></span>}
    </Link>
  );
}
