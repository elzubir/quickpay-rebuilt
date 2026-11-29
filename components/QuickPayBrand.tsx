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
  const classes = [
    "qp-brand-lockup",
    inverted ? "is-inverted" : "",
    compact ? "is-compact" : "",
    className,
  ].filter(Boolean).join(" ");

  return (
    <Link href={href} className={classes} aria-label="QuickPay home" title="QuickPay home">
      <svg
        className="qp-brand-symbol"
        viewBox="0 0 44 44"
        role="img"
        aria-label="QuickPay"
        focusable="false"
      >
        <circle
          cx="19.5"
          cy="19.5"
          r="14.2"
          fill="none"
          stroke="currentColor"
          strokeWidth="5"
        />
        <path
          d="M29.5 29.5 39 39"
          fill="none"
          stroke="#FF805C"
          strokeWidth="5.2"
          strokeLinecap="round"
        />
      </svg>
      <span className="qp-brand-word">Quick<span>Pay</span></span>
    </Link>
  );
}
