import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "QuickPay — Simple, secure checkout", description: "Fast QR-led checkout and clear payment reporting for your business.", applicationName: "QuickPay" };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en-GB"><head><script src="https://js.stripe.com/dahlia/stripe.js" /></head><body>{children}</body></html>; }
