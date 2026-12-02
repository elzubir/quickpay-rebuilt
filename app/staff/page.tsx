import type { Metadata } from "next";
import { ArrowRight, Mail, UserRound, LockKeyhole } from "lucide-react";
import QuickPayPublicNav from "@/components/QuickPayPublicNav";
import QuickPayIcon from "@/components/QuickPayIcon";

export const metadata: Metadata = {
  title: "Staff access | QuickPay",
  description: "How invited QuickPay team members sign in to their business workspace.",
  robots: { index: false, follow: false },
};

export default function StaffAccessPage() {
  return (
    <div className="qpi-shell">
      <QuickPayPublicNav active="staff" />
      <main className="qpi-main">
        <header className="qpi-hero">
          <span className="qpi-eyebrow"><i/> QUICKPAY / TEAM ACCESS</span>
          <h1>Your access.<br/><em>Your own account.</em></h1>
          <p><QuickPayIcon name="verified" placement="staff.verified-note" fallback="BadgeCheck" size={17} className="qpi-verified-icon"/>QuickPay team members sign in with their own verified account. You do not need the business owner's password or a shared staff PIN.</p>
          <div className="qpi-hero-actions">
            <a className="qpi-button qp-rocket-launch" href="/business?mode=login&amp;from=staff">Team member sign in <ArrowRight size={16}/></a>
            <a className="qpi-button qpi-button-secondary" href="/help">Read the help guide</a>
          </div>
        </header>

        <section className="qpi-section">
          <h2>How team access works</h2>
          <div className="qpi-grid">
            <article className="qpi-card"><span className="qpi-card-kicker">01 / INVITATION</span><h3><Mail size={17}/> Your owner invites you</h3><p>The business owner or an authorised administrator sends an invitation to the email address they have added to the team.</p></article>
            <article className="qpi-card"><span className="qpi-card-kicker">02 / SETUP</span><h3><UserRound size={17}/> Accept and set a password</h3><p>Open the latest invitation email and follow its secure link. Complete the account setup using your own password.</p></article>
            <article className="qpi-card"><span className="qpi-card-kicker">03 / SIGN IN</span><h3><LockKeyhole size={17}/> Return using your account</h3><p>After accepting the invitation, use this page to sign in with the same email address and password.</p></article>
          </div>
        </section>

        <div className="qpi-note qpi-note-neutral"><strong>Access is controlled by your business</strong>Your available pages and actions depend on the role and permissions assigned by the business owner or administrator. If you have not received an invitation, contact them directly.</div>

        <section className="qpi-section">
          <h2>Having trouble?</h2>
          <ul className="qpi-list">
            <li>Use the newest invitation email. Older or already-used invitation links may no longer work.</li>
            <li>Open the invitation link in the same browser where you will finish setup.</li>
            <li>If you already accepted the invitation, use Forgot password? on the sign-in page to request a reset.</li>
            <li>If your account has been removed or the invitation is no longer valid, ask the business owner or administrator to review your access.</li>
          </ul>
          <div className="qpi-links"><a className="qpi-inline-link" href="/business?mode=login&amp;from=staff">Continue to team sign in</a><a className="qpi-inline-link" href="/contact">Contact information</a></div>
        </section>
      </main>
      <footer className="qpi-footer"><span>QuickPay · Team access</span><nav><a href="/help">Help</a><a href="/privacy">Privacy</a><a href="/">Home</a></nav></footer>
    </div>
  );
}
