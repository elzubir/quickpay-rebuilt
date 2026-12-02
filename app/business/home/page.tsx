"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Building2, CheckCircle2, Clock3, Plus, ShieldCheck, UserRound, WalletCards } from "lucide-react";
import QuickPayBrand from "@/components/QuickPayBrand";
import QuickPayIcon from "@/components/QuickPayIcon";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import { forgetBusinessSession, hasActiveTabSession, readJwtSessionId, rememberBusinessSession } from "@/lib/session-preferences";
import "./home.css";
import "./home-quality.css";

type Business = {
  id: string; name: string; slug: string; status: string; role: string;
  logo_url: string | null; brand_primary_color: string; country_code: string; currency: string;
};

export default function BusinessHomePage() {
  const router = useRouter();
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const auth = getSupabaseBrowserClient();
    const { data: { subscription } } = auth.auth.onAuthStateChange((event, session) => {
      if (!cancelled && event === "SIGNED_OUT" && !session) router.replace("/business?mode=login");
    });
    const load = async () => {
      try {
        const { data, error: sessionError } = await auth.auth.getSession();
        if (sessionError) throw sessionError;
        if (!data.session) { router.replace("/business?mode=login"); return; }
        const token = data.session.access_token;
        const sessionId = readJwtSessionId(token);
        if (!sessionId) throw new Error("Your sign-in session could not be identified. Sign in again.");
        const registrationResponse = await fetch("/api/business/session", {
          method: "POST",
          headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
          body: JSON.stringify({ newSignIn: false }), cache: "no-store"
        });
        const registration = await registrationResponse.json().catch(() => ({}));
        if (!registrationResponse.ok) throw new Error(registration.error || "Your browser session could not be verified.");
        const remembered = registration.rememberDevice === true;
        if (!remembered && !hasActiveTabSession(sessionId)) {
          await fetch("/api/business/session", { method: "DELETE", headers: { Authorization: "Bearer " + token }, cache: "no-store" }).catch(() => undefined);
          forgetBusinessSession(sessionId);
          await auth.auth.signOut({ scope: "local" });
          router.replace("/business?mode=login&reason=expired");
          return;
        }
        rememberBusinessSession(sessionId, remembered);
        const headers = { Authorization: "Bearer " + token };
        const [businessResponse, profileResponse] = await Promise.all([
          fetch("/api/businesses", { headers, cache: "no-store" }),
          fetch("/api/profile", { headers, cache: "no-store" })
        ]);
        const [businessData, profileData] = await Promise.all([
          businessResponse.json().catch(() => ({})), profileResponse.json().catch(() => ({}))
        ]);
        if (!businessResponse.ok) throw new Error(businessData.error || "Could not load your project workspaces.");
        if (!cancelled) {
          setBusinesses(Array.isArray(businessData.businesses) ? businessData.businesses : []);
          setEmail(data.session.user.email || "");
          setDisplayName(profileData.profile?.full_name || data.session.user.email?.split("@")[0] || "there");
        }
      } catch (reason) {
        if (!cancelled) {
          const message = reason instanceof Error ? reason.message : "Unable to load your QuickPay overview.";
          if (/expired|revoked|no longer active|sign in again/i.test(message)) {
            const { data } = await auth.auth.getSession();
            const id = data.session ? readJwtSessionId(data.session.access_token) : null;
            if (id) forgetBusinessSession(id);
            await auth.auth.signOut({ scope: "local" });
            router.replace("/business?mode=login&reason=expired");
          } else setError(message);
        }
      } finally { if (!cancelled) setLoading(false); }
    };
    void load();
    return () => { cancelled = true; subscription.unsubscribe(); };
  }, [router]);

  const activeCount = useMemo(() => businesses.filter(item => item.status === "active").length, [businesses]);

  if (loading) return <main className="qph-loading"><span className="qph-loader"/><strong>Preparing your project overview</strong><small>Loading your workspaces and account access.</small></main>;

  return (
    <main className="qph-page">
      <header className="qph-topbar">
        <QuickPayBrand href="/" className="qph-brand"/>
        <div className="qph-topbar-right">
          <span className="qph-secure"><i/> SECURE ACCOUNT</span>
          <a href="/business/profile" className="qph-profile-link"><span className="qph-avatar"><UserRound size={16}/></span><span>My profile</span><ArrowUpRight size={14}/></a>
        </div>
      </header>
      <div className="qph-container">
        <section className="qph-intro">
          <div>
            <span className="qph-eyebrow">YOUR QUICKPAY</span>
            <h1>Good to see you, <em>{displayName}</em>.</h1>
            <p>Here’s an overview of your projects and business workspaces. Choose one to continue where you left off.</p>
          </div>
          <div className="qph-account-chip"><span className="qph-account-avatar">{(displayName || email || "Q").slice(0,1).toUpperCase()}</span><span><strong>{displayName}</strong><small>{email}</small></span></div>
        </section>

        {error && <div className="qph-error" role="alert">{error}</div>}

        <section className="qph-stats" aria-label="Workspace summary">
          <article><span className="qph-stat-icon"><QuickPayIcon name="workspace" placement="business-home.workspace-stat" fallback="PanelsTopLeft" size={20}/></span><div><small>YOUR WORKSPACES</small><strong>{businesses.length}</strong><span>{businesses.length === 1 ? "Project available" : "Projects available"}</span></div></article>
          <article><span className="qph-stat-icon"><CheckCircle2 size={18}/></span><div><small>ACTIVE PROJECTS</small><strong>{activeCount}</strong><span>Ready to open</span></div></article>
          <article><span className="qph-stat-icon"><QuickPayIcon name="protected" placement="business-home.protected-stat" fallback="ShieldCheck" size={20}/></span><div><small>ACCOUNT ACCESS</small><strong>Protected</strong><span>Personal sign-in secured</span></div></article>
        </section>

        <section className="qph-project-section">
          <div className="qph-section-heading"><div><span className="qph-eyebrow">PROJECT DIRECTORY</span><h2>Your projects</h2><p>Each workspace keeps its own business details, team, locations and activity.</p></div><a href="/business/profile" className="qph-create-link"><Plus size={16}/> Add a business</a></div>
          {businesses.length ? <div className="qph-project-grid">{businesses.map((business,index)=><article className="qph-project-card" key={business.id} style={{animationDelay:(index*55)+"ms"}}>
            <div className="qph-project-card-head"><span className="qph-project-logo" style={{background:business.brand_primary_color || "#405cf5"}}>{business.logo_url ? <img src={business.logo_url} alt=""/> : <QuickPayIcon name="workspace" placement="business-home.workspace-card" fallback="PanelsTopLeft" size={22}/>}</span><span className={"qph-project-status "+(business.status==="active"?"is-active":"") }><i/>{business.status==="active"?"Active":"Setup"}</span></div>
            <div className="qph-project-copy"><span className="qph-project-type">BUSINESS WORKSPACE</span><h3>{business.name}</h3><p>{business.slug}</p></div>
            <div className="qph-project-meta"><span><UserRound size={13}/>{business.role==="collector"?"Team member":business.role}</span><span><WalletCards size={13}/>{business.country_code || "GB"} · {business.currency || "GBP"}</span></div>
            <a className="qph-open-project" href={"/business/dashboard?businessId="+encodeURIComponent(business.id)} data-qp-transition>Open project dashboard <ArrowUpRight size={16}/></a>
          </article>)}</div> : <div className="qph-empty"><span><QuickPayIcon name="workspace" placement="business-home.empty-state" fallback="PanelsTopLeft" size={28}/></span><h3>Your first project starts here</h3><p>Create a business workspace to bring together its payments, people, locations and reports.</p><a href="/business/profile"><Plus size={16}/> Create your first business</a></div>}
        </section>

        <section className="qph-bottom-note"><span><Clock3 size={17}/></span><p><strong>Your projects, all in one place.</strong> Open a workspace to manage its day-to-day activity. Your personal profile and account security are kept separate.</p><a href="/business/profile">Account settings <ArrowUpRight size={14}/></a></section>
        <footer className="qph-footer"><span>QUICKPAY <i/> PROJECT OVERVIEW</span><span>{email}</span><a href="/help">Help centre</a></footer>
      </div>
    </main>
  );
}
