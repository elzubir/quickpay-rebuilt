import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import QuickPayPublicNav from "@/components/QuickPayPublicNav";

export const metadata: Metadata = {
  title: "Help centre | QuickPay",
  description: "Guidance for QuickPay business owners and invited team members.",
};

export default function HelpPage() {
  return (
    <div className="qpi-shell">
      <QuickPayPublicNav active="help" />
      <main className="qpi-main">
        <header className="qpi-hero">
          <span className="qpi-eyebrow"><i/> QUICKPAY / HELP CENTRE</span>
          <h1>Find your way<br/><em>around QuickPay.</em></h1>
          <p>Practical guidance for setting up a workspace, signing in, inviting a team and understanding which features are available.</p>
          <div className="qpi-hero-actions">
            <a className="qpi-button qp-rocket-launch" href="/business?mode=login">Open business sign in <ArrowRight size={16}/></a>
            <a className="qpi-button qpi-button-secondary" href="/staff">Team access guide</a>
          </div>
        </header>

        <section className="qpi-section">
          <h2>Accounts and access</h2>
          <div className="qpi-faq">
            <details open><summary>How do I create a business account?</summary><p>Choose Create workspace on the homepage, enter your name, email and a password that meets the displayed requirements, then confirm your email. After confirmation, sign in to continue setting up the business workspace.</p></details>
            <details><summary>How does a team member sign in?</summary><p>The business owner or an authorised administrator must invite the team member by email. The team member opens the invitation link, accepts it and creates their own password. They then sign in through the team access page using that email and password. The owner's password should never be shared.</p><p><a className="qpi-inline-link" href="/staff">Open the team access guide</a>.</p></details>
            <details><summary>What if I have forgotten my password?</summary><p>On the sign-in page, enter the email address for your account and choose Forgot password? Follow the reset email. If the reset link has expired, request a new one from the sign-in page.</p></details>
            <details><summary>Should I remember this browser?</summary><p>Only enable Remember this browser on a device you control. The current business-session configuration allows up to 30 days absolute duration and ends a remembered session after 14 days without activity. Do not select it on a shared or public computer.</p></details>
          </div>
        </section>

        <section className="qpi-section">
          <h2>Business workspace</h2>
          <div className="qpi-faq">
            <details><summary>How do I add a team member?</summary><p>Sign in as an owner or an authorised administrator and use Team access in the workspace. Add the team member's details and send the email invitation. Available actions depend on your role and permissions.</p></details>
            <details><summary>What happens when I remove a team member?</summary><p>Their active team access is removed. Historical payment attribution is retained so past business records remain understandable.</p></details>
            <details><summary>Can I export or print a staff QR code?</summary><p>The dashboard includes QR preview, PNG export and print actions. Check the preview and the assigned team member before displaying a printed code.</p></details>
            <details><summary>What should I do if a dashboard section is unavailable?</summary><p>Some actions depend on your business role, provider connection or the feature's development status. Ask the business owner or administrator to check your permissions and the provider setup before retrying.</p></details>
          </div>
        </section>

        <section className="qpi-section">
          <h2>Payments and availability</h2>
          <div className="qpi-faq">
            <details><summary>Is Tap to Pay available?</summary><p>No. Tap to Pay is shown as a roadmap item and is not available in the current web workspace.</p></details>
            <details><summary>Can I connect a live Stripe account?</summary><p>Do not assume live connected-account payments are available. The current connected-account integration is configured for test mode. Live onboarding and live charges must remain disabled until the integration has been completed, reviewed and deliberately enabled by the project operator.</p></details>
            <details><summary>Who handles a refund or payment query?</summary><p>For a purchase made from a business, contact that business first and provide the payment reference from your receipt. The business can review its records and use the payment provider's supported process where available.</p></details>
          </div>
        </section>

        <div className="qpi-note qpi-note-neutral"><strong>Still need help?</strong>For an invitation, role or workspace-access problem, contact the business owner or administrator. For a purchase, contact the business that took the payment. QuickPay's own operator support contact still needs to be published before public launch.</div>
      </main>
      <footer className="qpi-footer"><span>QuickPay · Help centre</span><nav><a href="/staff">Staff access</a><a href="/privacy">Privacy</a><a href="/terms">Terms draft</a><a href="/contact">Contact</a><a href="/">Home</a></nav></footer>
    </div>
  );
}
