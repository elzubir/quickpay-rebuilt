"use client";

import { useEffect, type ReactNode } from "react";
import {
  ArrowRight, ArrowUpRight, BarChart3, CheckCircle2, CreditCard, Link2, LockKeyhole,
  MapPin, Package, QrCode, Receipt, Smartphone, Users, WalletCards, Building2
} from "lucide-react";
import QuickPayBrand from "@/components/QuickPayBrand";
import "./home.css";

const qrPattern = "1111111001001011111111001011010100101110111010010101001000111111101000101111111001101010010110101011000100110110101001110001110001100101011010011101111001011011111111111011000100110110001001111111101100100010010001000111111101110101010010011111111";

function DecorativeQr() {
  return (
    <div className="qpx-qr-art" aria-hidden="true">
      {qrPattern.slice(0, 49).split("").map((cell, index) => (
        <i className={cell === "1" ? "is-on" : ""} key={index} />
      ))}
      <span className="qpx-qr-scan" />
    </div>
  );
}

function Reveal({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`qpx-reveal ${className}`.trim()}>{children}</div>;
}

export default function Home() {
  useEffect(() => {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const targets = Array.from(document.querySelectorAll<HTMLElement>(".qpx-reveal"));
    if (reduceMotion || !("IntersectionObserver" in window)) {
      targets.forEach(target => target.classList.add("is-visible"));
      return;
    }
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.14, rootMargin: "0px 0px -35px 0px" });
    targets.forEach(target => observer.observe(target));
    return () => observer.disconnect();
  }, []);

  return (
    <main className="qpx-home">
      <header className="qpx-nav">
        <QuickPayBrand />
        <nav className="qpx-nav-links" aria-label="Main navigation">
          <a href="#how-it-works">How it works</a>
          <a href="#tap-to-pay">Tap to Pay</a>
          <a href="#business-tools">Business tools</a>
        </nav>
        <div className="qpx-nav-actions">
          <a className="qpx-nav-login" href="/business?mode=login">Sign in</a>
          <a className="qpx-nav-signup" href="/business?mode=signup">Create workspace <ArrowUpRight size={15}/></a>
        </div>
      </header>

      <section className="qpx-hero">
        <div className="qpx-hero-grid-glow" aria-hidden="true" />
        <div className="qpx-hero-layout">
          <div className="qpx-hero-copy">
            <span className="qpx-kicker"><span /> BUSINESS PAYMENTS, BROUGHT TOGETHER</span>
            <h1>Every way to get paid.<br/><em>One place to manage it.</em></h1>
            <p>Organise your team, create QR payment journeys and keep business activity together. QuickPay is also being built to support Tap to Pay from a phone.</p>
            <div className="qpx-hero-actions">
              <a href="/business?mode=signup" className="qpx-primary-cta">Create your workspace <ArrowRight size={17}/></a>
              <a href="#tap-to-pay" className="qpx-quiet-cta">Explore Tap to Pay <ArrowUpRight size={16}/></a>
            </div>
            <div className="qpx-hero-trust">
              <span><LockKeyhole size={15}/> Business-controlled access</span>
              <span><Receipt size={15}/> One transaction record</span>
            </div>
          </div>

          <div className="qpx-hero-visual" aria-label="QuickPay product preview">
            <div className="qpx-orbit qpx-orbit-one" aria-hidden="true" />
            <div className="qpx-orbit qpx-orbit-two" aria-hidden="true" />
            <div className="qpx-preview-card">
              <div className="qpx-preview-top">
                <div className="qpx-preview-brand"><span className="qpx-mini-mark">Q</span><strong>Workspace</strong></div>
                <span className="qpx-preview-live"><i/> Preview</span>
              </div>
              <div className="qpx-preview-heading">
                <div><small>PAYMENT CHANNELS</small><h2>Choose how<br/>to get paid.</h2></div>
                <span className="qpx-preview-date">YOUR BUSINESS</span>
              </div>
              <div className="qpx-channel-grid">
                <article className="qpx-channel-card qpx-channel-qr">
                  <div className="qpx-channel-icon"><QrCode size={19}/></div>
                  <div><strong>QR payments</strong><small>Individual staff links</small></div>
                  <DecorativeQr />
                  <span className="qpx-channel-status"><i/> Workspace tools</span>
                </article>
                <article className="qpx-channel-card qpx-channel-tap">
                  <div className="qpx-channel-icon"><Smartphone size={19}/></div>
                  <div><strong>Tap to Pay</strong><small>Contactless on a phone</small></div>
                  <div className="qpx-tap-graphic" aria-hidden="true"><span/><span/><span/><Smartphone size={30}/></div>
                  <span className="qpx-channel-status is-planned">Mobile app in development</span>
                </article>
              </div>
              <div className="qpx-preview-footer">
                <div><span className="qpx-preview-avatar">N</span><span><strong>Northside Coffee</strong><small>Business workspace</small></span></div>
                <span className="qpx-preview-footer-tag"><Building2 size={13}/> Team &amp; activity</span>
              </div>
            </div>
            <div className="qpx-float-note qpx-float-note-one"><span><Users size={15}/></span><div><strong>Team access</strong><small>Managed in one place</small></div></div>
            <div className="qpx-float-note qpx-float-note-two"><span><Receipt size={15}/></span><div><strong>Payment records</strong><small>One business view</small></div></div>
          </div>
        </div>
        <div className="qpx-hero-bottom"><span>QR PAYMENT TOOLS</span><span>TEAM MANAGEMENT</span><span>TAP TO PAY IN DEVELOPMENT</span></div>
      </section>

      <section className="qpx-value-strip" aria-label="QuickPay benefits">
        <div><span className="qpx-value-icon"><QrCode size={19}/></span><div><strong>One QR per team member</strong><small>Know which staff profile a customer scanned.</small></div></div>
        <div><span className="qpx-value-icon"><Smartphone size={19}/></span><div><strong>Tap to Pay on mobile</strong><small>A planned contactless option for compatible phones.</small></div></div>
        <div><span className="qpx-value-icon"><Receipt size={19}/></span><div><strong>One business workspace</strong><small>Keep people, payment activity and settings together.</small></div></div>
      </section>

      <section className="qpx-section qpx-how" id="how-it-works">
        <div className="qpx-section-inner">
          <Reveal className="qpx-section-heading">
            <div><span className="qpx-section-number">01</span><span className="qpx-section-label">HOW QUICKPAY FITS TOGETHER</span></div>
            <div><h2>Less switching.<br/><em>More visibility.</em></h2><p>QuickPay connects the parts around a payment: the business, the person serving the customer and the record that follows.</p></div>
          </Reveal>
          <div className="qpx-steps">
            <Reveal className="qpx-step">
              <div className="qpx-step-top"><span>01</span><Building2 size={19}/></div>
              <div className="qpx-step-icon"><Building2 size={25}/></div>
              <h3>Set up your business</h3>
              <p>Add your business details, locations and the people who need access.</p>
            </Reveal>
            <Reveal className="qpx-step">
              <div className="qpx-step-top"><span>02</span><WalletCards size={19}/></div>
              <div className="qpx-step-icon"><QrCode size={25}/></div>
              <h3>Choose a payment route</h3>
              <p>Prepare staff QR profiles now, with Tap to Pay planned through the mobile app.</p>
            </Reveal>
            <Reveal className="qpx-step">
              <div className="qpx-step-top"><span>03</span><Receipt size={19}/></div>
              <div className="qpx-step-icon"><Receipt size={25}/></div>
              <h3>Review the record</h3>
              <p>Keep transactions, staff attribution and business reporting in one workspace.</p>
            </Reveal>
          </div>
        </div>
      </section>

      <section className="qpx-tap-section" id="tap-to-pay">
        <div className="qpx-tap-inner">
          <Reveal className="qpx-tap-copy">
            <span className="qpx-pill qpx-pill-planned"><i/> IN DEVELOPMENT</span>
            <h2>Take contactless.<br/><em>Without carrying a reader.</em></h2>
            <p>QuickPay is being designed to let eligible businesses accept contactless cards and digital wallets directly on a compatible phone through Tap to Pay.</p>
            <div className="qpx-tap-benefits">
              <span><CheckCircle2 size={16}/> Compatible iPhone and Android devices</span>
              <span><CheckCircle2 size={16}/> Contactless cards and supported wallets</span>
              <span><CheckCircle2 size={16}/> Linked to your business payment records</span>
            </div>
            <a href="/business?mode=signup" className="qpx-outline-cta">Set up a business workspace <ArrowRight size={16}/></a>
            <small className="qpx-tap-note">Tap to Pay is not active in this web app yet. It requires a dedicated QuickPay mobile app and payment-provider integration.</small>
          </Reveal>
          <Reveal className="qpx-tap-demo">
            <div className="qpx-phone-glow" aria-hidden="true"/>
            <div className="qpx-phone">
              <div className="qpx-phone-notch"/>
              <div className="qpx-phone-screen">
                <div className="qpx-phone-top"><QuickPayBrand compact/><span>PAYMENT</span></div>
                <div className="qpx-phone-amount"><small>AMOUNT DUE</small><strong>£24.50</strong><span>Northside Coffee</span></div>
                <div className="qpx-nfc-area"><span/><span/><span/><div><Smartphone size={35}/></div></div>
                <strong className="qpx-phone-ready">Ready for contactless</strong>
                <small className="qpx-phone-caption">Illustrative mobile experience</small>
              </div>
            </div>
            <div className="qpx-tap-badge"><CreditCard size={16}/><span><strong>Tap to Pay</strong><small>Mobile app feature</small></span></div>
          </Reveal>
        </div>
      </section>

      <section className="qpx-section qpx-tools" id="business-tools">
        <div className="qpx-section-inner">
          <Reveal className="qpx-section-heading">
            <div><span className="qpx-section-number">02</span><span className="qpx-section-label">THE BUSINESS WORKSPACE</span></div>
            <div><h2>The tools behind<br/><em>every transaction.</em></h2><p>Keep the practical work close to the payment: staff, products, locations, links and the transaction history.</p></div>
          </Reveal>
          <div className="qpx-tool-grid">
            <Reveal className="qpx-tool-card qpx-tool-featured"><span className="qpx-tool-icon"><Users size={21}/></span><h3>People &amp; permissions</h3><p>Give each team member their own sign-in and manage access from the owner workspace.</p><a href="/business?mode=signup">Manage your team <ArrowUpRight size={15}/></a></Reveal>
            <Reveal className="qpx-tool-card"><span className="qpx-tool-icon"><QrCode size={21}/></span><h3>Staff QR profiles</h3><p>Keep each staff member's QR destination linked to their profile.</p></Reveal>
            <Reveal className="qpx-tool-card"><span className="qpx-tool-icon"><Link2 size={21}/></span><h3>Payment links</h3><p>Prepare reusable payment requests and share them with customers.</p></Reveal>
            <Reveal className="qpx-tool-card"><span className="qpx-tool-icon"><Package size={21}/></span><h3>Products &amp; services</h3><p>Organise your catalogue in the same workspace as the team.</p></Reveal>
            <Reveal className="qpx-tool-card"><span className="qpx-tool-icon"><MapPin size={21}/></span><h3>Locations</h3><p>Keep branches and staff assignments connected.</p></Reveal>
            <Reveal className="qpx-tool-card"><span className="qpx-tool-icon"><BarChart3 size={21}/></span><h3>Reports &amp; records</h3><p>Review transaction history, refunds and business activity.</p></Reveal>
          </div>
        </div>
      </section>

      <section className="qpx-final-cta">
        <div className="qpx-final-cta-inner">
          <div><span className="qpx-section-label">START WITH YOUR BUSINESS</span><h2>Bring your payment<br/>operations together.</h2></div>
          <div className="qpx-final-actions"><a href="/business?mode=signup" className="qpx-primary-cta">Create workspace <ArrowRight size={17}/></a><a href="/staff" className="qpx-final-staff">Staff sign in <ArrowUpRight size={15}/></a></div>
        </div>
      </section>

      <footer className="qpx-footer">
        <div className="qpx-footer-inner">
          <div><QuickPayBrand inverted/><p>Payment tools and business operations, brought together.</p></div>
          <div className="qpx-footer-links"><a href="/business?mode=login">Business sign in</a><a href="/staff">Staff access</a><a href="/privacy">Privacy</a></div>
          <span className="qpx-copyright">© {new Date().getFullYear()} QuickPay</span>
        </div>
      </footer>
    </main>
  );
}
