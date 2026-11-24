"use client";

import Image from "next/image";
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
  const classes = ["qp-brand-lockup", inverted ? "is-inverted" : "", compact ? "is-compact" : "", className]
    .filter(Boolean)
    .join(" ");

  return (
    <Link href={href} className={classes} aria-label="QuickPay home" title="QuickPay home">
      <Image
        src="/quickpay-logo.webp"
        alt="QuickPay"
        width={200}
        height={150}
        sizes={compact ? "54px" : "100px"}
        priority={!compact}
        className="qp-brand-logo-image"
      />
    </Link>
  );
}
