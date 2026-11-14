import { ArrowRight, ArrowUpRight, CheckCircle2, LockKeyhole, QrCode, ShieldCheck, Users, ChartNoAxesCombined, Building2, WalletCards } from "lucide-react";
import AdSenseUnit from "@/components/AdSenseUnit";

export default function Home() {
  return (
    <main className="qp-overview">
      <nav className="qp-overview-nav">
        <a className="qp-overview-brand" href="/"><span><QrCode size={20}/></span> quickpay<span className="qp-overview-dot">.</span></a>
        <div className="qp-overview-links"><a href="#how-it-works">How it works</a><a href="#features">Features</a><a href="#about">Who we are</a><a href="/fundraise">Community</a></div>
        <div className="qp-overview-actions"><a className="qp-overview-login" href="/business?mode=login">Log in</a><a className="qp-overview-signup" href="/business?mode=signup">Create account <ArrowUpRight size={15}/></a></div>
      </nav>
      <section className="qp-overview-hero">
        <div className="qp-overview-hero-copy">
          <span className="qp-overview-eyebrow"><i/> A simpler way to collect payments</span>
          <h1>Make payments<br/>the <em>easy part.</em></h1>
          <p>QuickPay brings QR-led checkout and practical business tools together, helping customers pay with less friction and giving teams a clearer view of their activity.</p>
          <div className="qp-overview-cta"><a className="qp-overview-primary" href="/business?mode=signup">Get started <ArrowRight size={17}/></a><a className="qp-overview-secondary" href="/pay">Try customer checkout <ArrowUpRight size={16}/></a></div>
          <div className="qp-overview-trust"><span><ShieldCheck size={16}/> Secure payment processing</span><span><CheckCircle2 size={16}/> Clear payment records</span></div>
        </div>
        <div className="qp-overview-visual" aria-label="QuickPay checkout preview">
          <div className="qp-overview-glow"/>
          <div className="qp-overview-preview">
            <div className="qp-preview-top"><span className="qp-preview-mark"><QrCode size={18}/></span><span>QUICKPAY CHECKOUT</span><span className="qp-preview-lock"><LockKeyhole size={14}/> SECURE</span></div>
            <div className="qp-preview-business"><span className="qp-preview-store"><Building2 size={22}/></span><div><strong>Your business</strong><small>Payment request</small></div><span className="qp-preview-status">Ready</span></div>
            <div className="qp-preview-amount"><small>AMOUNT DUE</small><strong>£24.50</strong><span>GBP · Example checkout</span></div>
            <div className="qp-preview-divider"/>
            <div className="qp-preview-row"><span>Payment reference</span><strong>Order #1042</strong></div>
            <div className="qp-preview-row"><span>Payment method</span><strong>Secure card checkout</strong></div>
            <div className="qp-preview-button"><LockKeyhole size={15}/> Continue securely <ArrowUpRight size={15}/></div>
            <div className="qp-preview-foot">Card details are entered with our payment provider.</div>
          </div>
          <div className="qp-overview-float"><span><ChartNoAxesCombined size={17}/></span><div><strong>Clearer visibility</strong><small>Know what has been paid</small></div></div>
        </div>
      </section>
      <section className="qp-overview-strip"><div><strong>01</strong><span>Simple customer checkout</span></div><div><strong>02</strong><span>QR-led payment journeys</span></div><div><strong>03</strong><span>Tools for your team</span></div></section>
      <section className="qp-overview-section" id="features"><div className="qp-overview-section-head"><span className="qp-overview-eyebrow">WHAT QUICKPAY OFFERS</span><h2>Everything starts with<br/><em>a clearer payment.</em></h2><p>Designed to make the payment journey straightforward for customers and easier to manage for businesses.</p></div>
        <div className="qp-overview-feature-grid">
          <article><span className="qp-feature-icon purple"><QrCode size={21}/></span><h3>QR-led checkout</h3><p>Let customers open a payment setup by scanning a code or following a shared link.</p><a href="/pay">Explore checkout <ArrowUpRight size={14}/></a></article>
          <article><span className="qp-feature-icon green"><Users size={21}/></span><h3>Team management</h3><p>Bring staff access and payment attribution into one organised business workspace.</p><a href="/business">Business workspace <ArrowUpRight size={14}/></a></article>
          <article><span className="qp-feature-icon amber"><ChartNoAxesCombined size={21}/></span><h3>Clear reporting</h3><p>Review payment activity and keep a clearer record of what has been processed.</p><a href="/business">See business tools <ArrowUpRight size={14}/></a></article>
        </div>
      </section>
      <section className="qp-overview-how" id="how-it-works"><div><span className="qp-overview-eyebrow">HOW IT WORKS</span><h2>Three steps.<br/><em>Less friction.</em></h2><p>QuickPay is built around a straightforward customer journey.</p><a href="/business?mode=signup" className="qp-overview-primary">Create your workspace <ArrowRight size={16}/></a></div><div className="qp-overview-steps"><article><b>01</b><div><h3>Set up your payment</h3><p>A business creates a payment setup with an amount and reference.</p></div></article><article><b>02</b><div><h3>Share a QR code or link</h3><p>Customers open the checkout on their own device.</p></div></article><article><b>03</b><div><h3>Complete and track</h3><p>The payment provider processes the card payment and the business can review its records.</p></div></article></div></section>
      <section className="qp-overview-about" id="about"><div className="qp-about-mark"><WalletCards size={28}/></div><div><span className="qp-overview-eyebrow">WHO WE ARE</span><h2>Built around a simple idea.</h2><p>QuickPay is an independent project focused on making everyday payment collection feel more straightforward. We bring together customer checkout, QR payment journeys and practical tools for the people running a business. We believe the useful technology should stay out of the way and make the important parts clearer.</p><div className="qp-about-note"><ShieldCheck size={17}/> Payments are processed by our payment provider; QuickPay does not ask customers to enter card details into a QuickPay form.</div></div></section>
      <section className="qp-overview-bottom"><div><span className="qp-overview-eyebrow">READY WHEN YOU ARE</span><h2>Give your payments<br/>a clearer home.</h2><p>Create a business account to get started with your workspace.</p></div><a href="/business?mode=signup" className="qp-overview-primary">Create a free account <ArrowRight size={17}/></a></section>
      <div className="qp-overview-ad"><AdSenseUnit/></div>
      <footer className="qp-overview-footer"><a className="qp-overview-brand" href="/"><span><QrCode size={18}/></span> quickpay<span className="qp-overview-dot">.</span></a><div><a href="/pay">Customer checkout</a><a href="/business">For businesses</a><a href="/fundraise">Community</a></div><small>Payments should feel straightforward. · Card payments processed by Stripe.</small></footer>
    </main>
  );
}
