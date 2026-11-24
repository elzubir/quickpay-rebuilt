import type { Metadata } from "next";
import { ArrowUpRight, Building2, Receipt, ShieldCheck } from "lucide-react";
import QuickPayPublicNav from "@/components/QuickPayPublicNav";

export const metadata: Metadata = {
  title: "Contact | QuickPay",
  description: "Where to direct QuickPay account, business and payment questions.",
  robots: { index: false, follow: false },
};

export default function ContactPage() {
  return (
    <div className="qpi-shell">
      <QuickPayPublicNav active="contact" />
      <main className="qpi-main">
        <header className="qpi-hero">
          <span className="qpi-eyebrow"><i/> QUICKPAY / CONTACT</span>
          <h1>Get to the<br/><em>right place.</em></h1>
          <p>The fastest route depends on whether your question is about a business workspace, a purchase or the QuickPay platform itself.</p>
        </header>
        <section className="qpi-section">
          <div className="qpi-grid">
            <article className="qpi-card"><span className="qpi-card-kicker">BUSINESS ACCESS</span><h3><Building2 size={17}/> Invitations and permissions</h3><p>Contact the business owner or administrator who invited you. They control staff invitations, roles and workspace permissions.</p><p><a className="qpi-inline-link" href="/staff">Read the team access guide</a>.</p></article>
            <article className="qpi-card"><span className="qpi-card-kicker">PAYMENT QUERY</span><h3><Receipt size={17}/> Purchases and refunds</h3><p>For a purchase made from a business, contact that business and include the payment reference from your receipt. Do not send full card numbers or bank login details.</p></article>
            <article className="qpi-card"><span className="qpi-card-kicker">PRIVACY AND PLATFORM</span><h3><ShieldCheck size={17}/> QuickPay operator</h3><p>The operator's legal name and monitored support/privacy email have not yet been supplied for publication. Those details must be added before public launch so people can contact the responsible operator.</p></article>
          </div>
        </section>
        <div className="qpi-note"><strong>Operator action required before public launch</strong>Publish a monitored support email, privacy contact and controller name. A contact page without a working route to the service operator is not a complete support channel.</div>
        <div className="qpi-links"><a className="qpi-inline-link" href="/help">Visit the help centre <ArrowUpRight size={14}/></a><a className="qpi-inline-link" href="/privacy">Read the privacy notice draft</a></div>
      </main>
      <footer className="qpi-footer"><span>QuickPay · Contact information</span><nav><a href="/help">Help</a><a href="/privacy">Privacy</a><a href="/terms">Terms draft</a><a href="/">Home</a></nav></footer>
    </div>
  );
}
