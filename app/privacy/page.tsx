import type { Metadata } from "next";
import QuickPayPublicNav from "@/components/QuickPayPublicNav";

export const metadata: Metadata = {
  title: "Privacy notice | QuickPay",
  description: "Information about the personal data QuickPay may handle.",
  robots: { index: false, follow: false },
};

export default function PrivacyPage() {
  return (
    <div className="qpi-shell">
      <QuickPayPublicNav active="privacy" />
      <main className="qpi-main">
        <header className="qpi-hero">
          <span className="qpi-eyebrow"><i/> QUICKPAY / PRIVACY</span>
          <h1>Clear about your data.<br/><em>Clear about your choices.</em></h1>
          <p>This notice describes the categories of information the current QuickPay application is designed to handle, why it is used, and the choices available for optional website technologies.</p>
        </header>

        <div className="qpi-note">
          <strong>Draft — owner details still need to be completed</strong>
          Before public launch, the project operator must add and verify the controller's legal name and contact details, confirm the lawful basis for each purpose, document retention periods, and review provider and international-transfer arrangements. This page is transparent about those outstanding items; it is not a completed legal notice.
        </div>

        <section className="qpi-section">
          <h2>1. Who is responsible?</h2>
          <p>QuickPay is an independent software project. The legal name and postal or electronic contact details of the person or organisation operating QuickPay have not been provided for publication. The operator must identify the data controller and publish a monitored privacy contact before the service is offered publicly.</p>
        </section>

        <section className="qpi-section">
          <h2>2. Information the application may handle</h2>
          <div className="qpi-grid">
            <article className="qpi-card"><span className="qpi-card-kicker">ACCOUNT</span><h3>Business accounts</h3><p>Account email address, authentication identifiers, full name supplied during registration, business name and profile details, workspace role, and account settings.</p></article>
            <article className="qpi-card"><span className="qpi-card-kicker">TEAM</span><h3>Staff and access</h3><p>Team member name, invited email address, optional phone and job title, business role, invitation and access status, and QR-profile assignment.</p></article>
            <article className="qpi-card"><span className="qpi-card-kicker">OPERATIONS</span><h3>Payment records</h3><p>Payment amounts, currency, provider references, statuses, timestamps, refunds, disputes, staff attribution and customer email where supplied in a checkout flow.</p></article>
            <article className="qpi-card"><span className="qpi-card-kicker">SECURITY</span><h3>Device and session data</h3><p>Session identifiers, browser or device labels, hashed user-agent values, session activity and expiry information used to validate and manage remembered devices.</p></article>
            <article className="qpi-card"><span className="qpi-card-kicker">BUSINESS PROFILE</span><h3>Workspace details</h3><p>Business name and type, industry, description, website, company number where entered, support details, logo, brand settings, country and currency.</p></article>
            <article className="qpi-card"><span className="qpi-card-kicker">PREFERENCES</span><h3>Website choices</h3><p>Your optional analytics and advertising preferences, saved in local browser storage so the site can remember your selection.</p></article>
          </div>
          <p>The exact information depends on which functions a business chooses to use. QuickPay should not ask customers to send card numbers, bank login details or identity documents through support messages.</p>
        </section>

        <section className="qpi-section">
          <h2>3. Why information is used</h2>
          <p>The application uses information to authenticate account holders, create and manage business workspaces, invite team members, manage staff and QR profiles, display and reconcile payment activity, provide reports, maintain device sessions, prevent misuse and operate the website. The operator must document the appropriate UK GDPR lawful basis for each purpose before public launch; this draft does not choose a lawful basis on the operator's behalf.</p>
        </section>

        <section className="qpi-section">
          <h2>4. Payments and service providers</h2>
          <p>The current codebase includes Stripe-hosted checkout and payment-webhook functionality. Card entry for a hosted checkout takes place on the payment provider's page rather than in QuickPay's business dashboard. QuickPay may receive transaction and checkout details needed to show business records.</p>
          <p>Supabase is used for authentication and database services. Vercel hosts the web application. Google Tag Manager and Google AdSense scripts are configured as optional website technologies and are only requested after the corresponding preference is allowed in the cookie controls.</p>
          <p>Connected-account onboarding and live payment processing must not be assumed to be available: the current project configuration keeps the connected-account integration in test mode. The operator must confirm the exact provider roles, contracts, subprocessors and transfer safeguards before launch.</p>
        </section>

        <section className="qpi-section">
          <h2>5. Cookies, local storage and choices</h2>
          <p>Essential browser storage supports sign-in/session behaviour and remembers your privacy selection. Optional analytics and advertising are controlled separately. You can reject optional technologies or customise the choices and later reopen the controls using the <strong>Cookie settings</strong> button.</p>
          <div className="qpi-note qpi-note-neutral"><strong>Your choice matters</strong>Rejecting optional analytics or advertising does not intentionally disable essential account or security functions. The current preference is stored in this browser; clearing browser storage may cause the choice panel to appear again.</div>
          <p>For general information about storage and access technologies, see the <a className="qpi-inline-link" href="https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/" target="_blank" rel="noreferrer">Information Commissioner's Office guidance</a>.</p>
        </section>

        <section className="qpi-section">
          <h2>6. Retention and security</h2>
          <p>The application uses account access checks, server-side business-session validation and role-based permissions. Session records include device and expiry information. Staff passcode-only access has been retired in favour of verified QuickPay accounts and invitation acceptance.</p>
          <p>A documented retention schedule has not yet been supplied. The operator must set appropriate periods for account records, staff records, payment and accounting records, security logs, backups and support correspondence. No online service can guarantee absolute security.</p>
        </section>

        <section className="qpi-section">
          <h2>7. Your choices and rights</h2>
          <p>You can change optional analytics and advertising choices through Cookie settings. Depending on the circumstances and applicable law, individuals may also have rights to request access, correction, deletion, restriction or portability, or to object to certain processing. Requests must be sent to the controller using the contact details that the operator still needs to publish.</p>
          <p>You may also raise a concern with the <a className="qpi-inline-link" href="https://ico.org.uk/make-a-complaint/" target="_blank" rel="noreferrer">Information Commissioner's Office</a>.</p>
        </section>

        <div className="qpi-note">
          <strong>Information still required from the project operator</strong>
          Controller legal name and contact address; a monitored privacy email; confirmed lawful bases; exact retention periods; provider/subprocessor and international-transfer checks; and a reviewed process for data-rights requests.
        </div>
      </main>
      <footer className="qpi-footer"><span>QuickPay · Privacy notice draft</span><nav><a href="/help">Help</a><a href="/terms">Terms draft</a><a href="/contact">Contact</a><a href="/">Home</a></nav></footer>
    </div>
  );
}
