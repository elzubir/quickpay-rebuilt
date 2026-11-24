import type { Metadata } from "next";
import QuickPayPublicNav from "@/components/QuickPayPublicNav";

export const metadata: Metadata = {
  title: "Terms of use | QuickPay",
  description: "Working draft of the terms for QuickPay business and team workspace access.",
  robots: { index: false, follow: false },
};

export default function TermsPage() {
  return (
    <div className="qpi-shell">
      <QuickPayPublicNav active="terms" />
      <main className="qpi-main">
        <header className="qpi-hero">
          <span className="qpi-eyebrow"><i/> QUICKPAY / TERMS</span>
          <h1>Clear expectations.<br/><em>Responsible use.</em></h1>
          <p>This working draft outlines the topics that the QuickPay operator needs to settle before publishing binding service terms.</p>
        </header>

        <div className="qpi-note">
          <strong>Working draft — not final terms or a contract</strong>
          The operator's legal identity, support address, pricing, commercial responsibilities, complaints route, governing law and final payment-provider arrangements have not been supplied. These terms must be completed and reviewed before public launch. Do not rely on this draft as a complete agreement.
        </div>

        <section className="qpi-section">
          <h2>1. The service</h2>
          <p>QuickPay is being developed as a business workspace for managing business details, team access, QR profiles and payment-related records. Some features may be in development, limited to test mode or unavailable. The operator must publish a precise description of the live service and supported regions before launch.</p>
        </section>
        <section className="qpi-section">
          <h2>2. Accounts and security</h2>
          <p>Account holders should provide accurate account information, keep their sign-in details private, use their own account and notify the relevant business owner if they suspect unauthorised access. Team members should not share passwords. Workspace access and actions depend on the role and permissions assigned by the business.</p>
        </section>
        <section className="qpi-section">
          <h2>3. Business and team responsibilities</h2>
          <p>A business owner or authorised administrator is responsible for choosing team members, assigning permissions, maintaining accurate business information and removing access when it is no longer appropriate. Businesses should only add staff information they are authorised to use.</p>
        </section>
        <section className="qpi-section">
          <h2>4. Payments and payment providers</h2>
          <p>Payment functionality may depend on third-party payment services and their own onboarding, eligibility, terms and risk controls. The business using QuickPay remains responsible for its goods or services, customer communications, fulfilment and its obligations to customers. The final terms must clearly describe QuickPay's and each provider's contractual roles, fees, settlement arrangements, disputes and refund responsibilities.</p>
        </section>
        <section className="qpi-section">
          <h2>5. Acceptable use</h2>
          <p>Users must not misuse the service, attempt to access another person's account or business, interfere with the platform, submit false information, bypass security controls or use the service unlawfully. The operator must define a proportionate investigation and suspension process.</p>
        </section>
        <section className="qpi-section">
          <h2>6. Availability, records and changes</h2>
          <p>Online services can be interrupted by maintenance, outages or third-party provider issues. The operator must define how service interruptions, data exports, account closure and record-retention requirements will be handled. No specific service-level commitment is made by this draft.</p>
        </section>
        <section className="qpi-section">
          <h2>7. Fees, cancellation and complaints</h2>
          <p>No pricing, subscription, transaction fee, cancellation policy or formal complaints route has been confirmed in this draft. These details must be supplied by the operator and clearly shown before a business is asked to accept paid terms.</p>
        </section>
        <section className="qpi-section">
          <h2>8. Operator and legal details</h2>
          <p>The operator must add its legal name, contact address, support and complaints contact, governing law and dispute-resolution process. The completed terms should be reviewed for the countries and types of businesses in which QuickPay will operate.</p>
        </section>
        <div className="qpi-note qpi-note-neutral"><strong>Related information</strong>See the <a className="qpi-inline-link" href="/privacy">privacy notice draft</a> and <a className="qpi-inline-link" href="/contact">contact information</a>. The operator must complete and approve these documents together.</div>
      </main>
      <footer className="qpi-footer"><span>QuickPay · Terms of use draft</span><nav><a href="/help">Help</a><a href="/privacy">Privacy</a><a href="/contact">Contact</a><a href="/">Home</a></nav></footer>
    </div>
  );
}
