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
        <path d="M35.7 13.2a15.4 15.4 0 1 0 .2 21.1" fill="none" stroke="#C9FB69" strokeWidth="2.1" strokeLinecap="round" opacity=".92"/>
        <path d="M34.8 7.7C25.6 10.2 17.8 18 13.7 29.4l10.9 7.1C36 32.1 41.1 21.7 39.1 11.1a22 22 0 0 0-4.3-3.4Z" fill="#F5F4EE"/>
        <path d="M34.8 7.7C27.6 13.4 21.4 21.1 17.7 31.9l6.9 4.6C36 32.1 41.1 21.7 39.1 11.1a22 22 0 0 0-4.3-3.4Z" fill="#DCE8E4"/>
        <circle cx="29.8" cy="19.3" r="5.2" fill="#10212B" stroke="#91E4D0" strokeWidth="1.7"/>
        <circle cx="29.8" cy="19.3" r="2" fill="#C9FB69"/>
        <path d="m16.3 27.5-7.2 2.2 1.1 9.1 9-6.2m3.9 2.1-1.1 8.5 8.6-5.8" fill="#C9FB69"/>
        <path d="M20.8 36.2c-1.8 4-.9 7 1.4 9.4 1.3-3.4 3.5-5.9 6.8-7.7" fill="none" stroke="#FF9B69" strokeWidth="2.8" strokeLinecap="round"/>
        <path d="M12.3 18.3 7.5 20.8" stroke="#91E4D0" strokeWidth="1.8" strokeLinecap="round"/>
      </svg>
      {!compact && <span className="qp-brand-word">Quick<span>Pay</span><i>.</i></span>}
    </Link>
  );
}
