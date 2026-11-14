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
        <path d="M30.8 8.5C22.1 12.2 15.4 20 12.2 31l11.1 6.5c10.8-3.6 18.2-11 20-23.6-3.5-3.2-7.6-5.1-12.5-5.4Z" fill="#F5F4EE" />
        <circle cx="31.1" cy="20.1" r="5.1" fill="#10212B" />
        <path d="m15.1 29.2-7.2 1.4 1.5-10.1 9.9-2.7m6.2 17.6-2.8 9.5-8.7-7.1" fill="#C9FB69" stroke="#C9FB69" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M34.3 29.4c-1 5.2 0 8.7 3.5 11.4 1.5-4.3 3.8-7.6 7.3-9.9" fill="none" stroke="#FF9B69" strokeWidth="3" strokeLinecap="round" />
      </svg>
      {!compact && <span className="qp-brand-word">Quick<span>Pay</span><i>.</i></span>}
    </Link>
  );
}
