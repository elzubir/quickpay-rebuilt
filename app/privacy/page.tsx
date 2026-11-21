import type { Metadata } from "next";
import QuickPayPublicNav from "@/components/QuickPayPublicNav";
import "./privacy-redesign.css";

export const metadata: Metadata = {
  title: "Privacy | QuickPay",
  description: "How QuickPay handles account, staff, payment and website information.",
  robots: { index: false, follow: false },
};

export default function PrivacyPage() {
  return (
    <div className="qpx-privacy-page">
      <QuickPayPublicNav active="privacy" />
      <header className="qpx-privacy-hero">
        <div className="qpx-privacy-hero-inner">
          <span className="qpx-privacy-kicker">QUICKPAY / PRIVACY</span>
          <h1>Clear about your data.<br /><em>Clear about your choices.</em></h1>
          <p>This notice explains the information QuickPay handles when people visit the site, use staff access, create a business workspace or make a payment.</p>
          <span className="qpx-privacy-updated">LAST REVIEWED · 14 NOVEMBER 2026</span>
        </div>
      </header>

      <main className="qpx-privacy-content">
        <nav className="qpx-privacy-toc" aria-label="Privacy notice sections">
          <strong>ON THIS PAGE</strong>
          <a href="#responsible">Who is responsible</a>
          <a href="#information">Information collected</a>
          <a href="#use">How it is used</a>
          <a href="#payments">Payments and providers</a>
          <a href="#cookies">Cookies and choices</a>
          <a href="#retention">Retention and security</a>
          <a href="#rights">Your choices and rights</a>
        </nav>

        <article className="qpx-privacy-article">
          <div className="qpx-privacy-notice">
            <strong>Project setup note — this notice still needs owner details.</strong>
            QuickPay is an independent project. Before the service is publicly launched, its operator must add the responsible legal name, a monitored privacy contact address, the applicable lawful bases and a documented retention schedule. Until those details are completed and checked, this page is an explanatory draft, not a finished legal privacy notice.
          </div>

          <section className="qpx-privacy-section" id="responsible">
            <h2>1. Who is responsible?</h2>
            <p>The QuickPay project operator is responsible for deciding why and how personal information handled directly by QuickPay is used. The operator's legal name and privacy contact details have not yet been supplied for publication.</p>
            <p>Where a payment, hosting or website service handles information for its own purposes, that provider may also have its own responsibilities and privacy notice.</p>
          </section>

          <section className="qpx-privacy-section" id="information">
            <h2>2. What information can QuickPay handle?</h2>
            <ul>
              <li><strong>Business accounts:</strong> account email address, authentication identifiers, business name, workspace role, profile details, support contact details and settings.</li>
              <li><strong>Staff access:</strong> staff display name, account identifier, active status, QR-code identifier and passcode authentication data. Staff passcodes are checked server-side and stored as protected hashes/digests rather than displayed as readable PINs.</li>
              <li><strong>Payment records:</strong> amount, currency, payment and refund status, timestamps, transaction identifiers, payment reference, staff attribution and customer email when supplied during checkout.</li>
              <li><strong>Business tax settings:</strong> registration status, country, tax treatment and the limited registration identifier detail entered in the workspace.</li>
              <li><strong>Security information:</strong> staff sign-in attempt timestamps and a hashed IP-derived value used to limit repeated passcode attempts.</li>
              <li><strong>Website preferences:</strong> the optional analytics and advertising choices saved in your browser.</li>
            </ul>
          </section>

          <section className="qpx-privacy-section" id="use">
            <h2>3. Why is the information used?</h2>
            <p>QuickPay uses the information described above to provide account access, manage business workspaces and staff, create staff QR destinations, display payment activity, reconcile provider-confirmed payments and refunds, protect accounts and reduce misuse.</p>
            <p>Optional analytics and advertising technologies may be used only when the corresponding choice is enabled in the privacy controls. The operator must document the appropriate UK data-protection lawful basis for each purpose before public launch.</p>
          </section>

          <section className="qpx-privacy-section" id="payments">
            <h2>4. Payments and service providers</h2>
            <p>QuickPay's current checkout uses Stripe-hosted Checkout. Card details are entered on Stripe's checkout page and handled by Stripe. QuickPay receives the payment information needed for its own payment records, such as the amount, status, transaction reference and any email address supplied.</p>
            <ul>
              <li><strong>Supabase:</strong> provides authentication and database services for business and staff records.</li>
              <li><strong>Stripe:</strong> provides hosted payment checkout and payment processing for the current legacy checkout.</li>
              <li><strong>Google:</strong> Google Tag Manager and Google AdSense are available for site measurement and advertising, subject to the choices made in the privacy controls.</li>
            </ul>
            <p>These providers process information under their own service terms and privacy documentation. Their exact configurations, account settings and applicable transfer safeguards should be checked by the project operator before public launch.</p>
            <p>Business payment-provider onboarding and connected-account checkout are not currently enabled in the business workspace.</p>
          </section>

          <section className="qpx-privacy-section" id="cookies">
            <h2>5. Cookies, local storage and similar technologies</h2>
            <p>QuickPay uses essential browser storage for functions such as maintaining an authenticated session, remembering staff access for the current browser session and saving your privacy choices.</p>
            <p>Google Tag Manager and Google AdSense are optional. They are not loaded by this site until you allow analytics, advertising or both. Your selection is saved in this browser and can be changed using the <strong>Cookie settings</strong> control.</p>
            <div className="qpx-privacy-callout">Rejecting optional technologies does not disable essential sign-in or payment functions. The privacy controls let you choose analytics and advertising separately.</div>
            <p>For general information about storage and access technologies, see the <a href="https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/" target="_blank" rel="noreferrer">Information Commissioner's Office guidance</a>.</p>
          </section>

          <section className="qpx-privacy-section" id="retention">
            <h2>6. Retention and security</h2>
            <p>QuickPay applies access controls and server-side checks to business and staff information. Staff passcodes are not shown in the dashboard as readable values, and the sign-in attempt control stores an IP-derived hash rather than the raw address.</p>
            <p>Information should be kept only for as long as needed for the relevant service, security, accounting and legal purposes. A specific retention schedule has not yet been set for this project and must be documented by the operator before public launch. No website can guarantee absolute security.</p>
          </section>

          <section className="qpx-privacy-section" id="rights">
            <h2>7. Your choices and rights</h2>
            <p>You can reject or customise optional analytics and advertising using the privacy panel, then revisit your choice through <strong>Cookie settings</strong>. Depending on the applicable law and circumstances, people may also have rights to request access to, correction of, deletion of or restriction of personal information, or to object to certain uses.</p>
            <p>To exercise data-protection rights, a working privacy contact must be published by the QuickPay operator. People may also raise concerns with the <a href="https://ico.org.uk/make-a-complaint/" target="_blank" rel="noreferrer">Information Commissioner's Office</a>.</p>
          </section>

          <div className="qpx-privacy-footer">
            <span>QuickPay · Privacy notice draft · 14 November 2026</span>
            <a href="/">Back to QuickPay home</a>
          </div>
        </article>
      </main>
    </div>
  );
}
