import type { Metadata } from "next";
import Script from "next/script";
import "./globals.css";
import "./quickpay-experience.css";
import "./quickpay-transition.css";
import "./quickpay-brand-system.css";
import "./quickpay-redesign.css";
import "./public-information.css";
import "./quickpay-ui-quality.css";
import "./quickpay-product-quality.css";
import QuickPayTransition from "@/components/QuickPayTransition";
import PrivacyConsent from "@/components/PrivacyConsent";

export const metadata: Metadata = {
  metadataBase: new URL("https://quickpay-rebuilt.vercel.app"),
  title: {
    default: "QuickPay — Business payments and team tools",
    template: "%s | QuickPay",
  },
  description: "Organise staff access, QR payment profiles and business activity in one clear workspace. Tap to Pay is in development for the QuickPay mobile app.",
  applicationName: "QuickPay",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "en_GB",
    url: "/",
    siteName: "QuickPay",
    title: "QuickPay — Business payments and team tools",
    description: "Organise staff access, QR payment profiles and business activity in one clear workspace.",
  },
  twitter: {
    card: "summary",
    title: "QuickPay — Business payments and team tools",
    description: "Organise staff access, QR payment profiles and business activity in one clear workspace.",
  },
  other: {
    "google-adsense-account": "ca-pub-3804673073889274",
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-GB">
      <head>
        <Script src="/api/client-config" strategy="beforeInteractive" />
      </head>
      <body>
        <QuickPayTransition />
        <PrivacyConsent />
        {children}
      </body>
    </html>
  );
}
