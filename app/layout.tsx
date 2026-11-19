import type { Metadata } from "next";
import Script from "next/script";
import "./globals.css";
import "./quickpay-experience.css";
import "./quickpay-transition.css";
import "./quickpay-brand-system.css";
import "./quickpay-redesign.css";
import QuickPayTransition from "@/components/QuickPayTransition";
import PrivacyConsent from "@/components/PrivacyConsent";

export const metadata: Metadata = {
  title: "QuickPay | Business payments and team tools",
  description: "Manage staff, QR payment profiles and business activity in one workspace. Tap to Pay is being developed for the QuickPay mobile app.",
  applicationName: "QuickPay",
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
