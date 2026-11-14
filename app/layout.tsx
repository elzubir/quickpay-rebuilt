import type { Metadata } from "next";
import Script from "next/script";
import "./globals.css";
import "./quickpay-experience.css";
import QuickPayTransition from "@/components/QuickPayTransition";

export const metadata: Metadata = {
  title: "QuickPay — Simple, secure checkout",
  description: "Fast QR-led checkout and clear payment reporting for your business.",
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
        <Script id="google-tag-initialise" strategy="beforeInteractive">
          {`window.dataLayer = window.dataLayer || [];
          function gtag(){window.dataLayer.push(arguments);}
          gtag('js', new Date());`
          }
        </Script>
        <Script
          id="google-tag-manager"
          async
          src="https://www.googletagmanager.com/gtm.js?id=GTM-P98TJGSF"
          strategy="beforeInteractive"
        />
      </head>
      <body>
        <QuickPayTransition />
        <Script
          async
          src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-3804673073889274"
          crossOrigin="anonymous"
          strategy="beforeInteractive"
        />
        {children}
      </body>
    </html>
  );
}
