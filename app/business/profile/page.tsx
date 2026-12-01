"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight, ArrowUpRight, ArrowDownToLine, BadgeCheck, Building2, Check, ChevronRight, Clock3,
  ExternalLink, Globe2, KeyRound, LogOut, Mail, MapPin, Pencil, Plus, Save,
  ShieldCheck, Settings2, Smartphone, UserRound, X
} from "lucide-react";
import QuickPayBrand from "@/components/QuickPayBrand";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import {
  forgetBusinessSession, hasActiveTabSession, readJwtSessionId, rememberBusinessSession
} from "@/lib/session-preferences";
import "./profile.css";
import "./profile-polish.css";

type Profile = {
  user_id: string;
  full_name: string;
  phone: string | null;
  timezone: string;
  created_at: string;
  updated_at: string;
};
type ProfileDevice = {
  id: string;
  device_label: string;
  remember_device: boolean;
  created_at: string;
  last_seen_at: string;
  idle_expires_at: string;
  current: boolean;
};
type Business = {
  id: string;
  name: string;
  slug: string;
  status: string;
  logo_url: string | null;
  brand_primary_color: string;
  brand_accent_color: string;
  country_code: string;
  currency: string;
  role: string;
};
type ProfileResponse = {
  user: { id: string; email: string; emailVerified: boolean; joinedAt: string | null };
  profile: Profile;
  devices: ProfileDevice[];
  currentSessionId: string;
};
type BusinessForm = {
  name: string;
  legalName: string;
  businessType: string;
  industry: string;
  businessDescription: string;
  companyNumber: string;
  websiteUrl: string;
  supportEmail: string;
  supportPhone: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  postcode: string;
};

const emptyBusinessForm: BusinessForm = {
  name: "",
  legalName: "",
  businessType: "sole_trader",
  industry: "Retail",
  businessDescription: "",
  companyNumber: "",
  websiteUrl: "",
  supportEmail: "",
  supportPhone: "",
  addressLine1: "",
  addressLine2: "",
  city: "",
  postcode: ""
};

const timeZones = [
  "Europe/London", "Europe/Dublin", "Europe/Stockholm", "Europe/Paris",
  "Europe/Berlin", "Europe/Rome", "Europe/Madrid", "Europe/Istanbul",
  "Africa/Tripoli", "Africa/Cairo", "Asia/Riyadh", "Asia/Dubai",
  "America/New_York", "America/Los_Angeles", "UTC"
];

function initials(name: string, email: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length > 1) return (words[0][0] + words[1][0]).toUpperCase();
  return (words[0]?.slice(0, 2) || email.slice(0, 2) || "Q").toUpperCase();
}

function formatDate(value: string | null | undefined) {
  if (!value) return "Not available";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not available";
  return date.toLocaleString("en-GB", {
    day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit"
  });
}

function formatTimeInZone(timeZone: string) {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone, hour: "2-digit", minute: "2-digit", hour12: false
    }).format(new Date());
  } catch {
    return "Unavailable";
  }
}

function countryName(code: string) {
  try {
    return new Intl.DisplayNames(["en-GB"], { type: "region" }).of(code) || code;
  } catch {
    return code;
  }
}

function niceRole(role: string) {
  return role === "collector" ? "Team member" : role.charAt(0).toUpperCase() + role.slice(1);
}

async function readJson(response: Response) {
  return response.json().catch(() => ({}));
}

export default function BusinessProfilePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [profileData, setProfileData] = useState<ProfileResponse | null>(null);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [profileTimezone, setProfileTimezone] = useState("Europe/London");
  const [createOpen, setCreateOpen] = useState(false);
  const [passwordResetBusy, setPasswordResetBusy] = useState(false);
  const [otherDevicesBusy, setOtherDevicesBusy] = useState(false);
  const [createStep, setCreateStep] = useState<1 | 2>(1);
  const [businessForm, setBusinessForm] = useState<BusinessForm>(emptyBusinessForm);
  const [activeAccountSection, setActiveAccountSection] = useState("qpp-workspaces");

  const displayName = profileData?.profile.full_name || profileData?.user.email.split("@")[0] || "there";
  const currentDevice = useMemo(
    () => profileData?.devices.find(device => device.current) || null,
    [profileData]
  );

  const loadProfile = useCallback(async (token: string) => {
    const headers = { Authorization: "Bearer " + token };
    const [profileResponse, businessResponse] = await Promise.all([
      fetch("/api/profile", { headers, cache: "no-store" }),
      fetch("/api/businesses", { headers, cache: "no-store" })
    ]);
    const [profileJson, businessJson] = await Promise.all([
      readJson(profileResponse), readJson(businessResponse)
    ]);
    if (!profileResponse.ok) throw new Error(profileJson.error || "Could not load your personal profile.");
    if (!businessResponse.ok) throw new Error(businessJson.error || "Could not load your business workspaces.");

    const profile = profileJson as ProfileResponse;
    setProfileData(profile);
    setBusinesses(businessJson.businesses || []);
    setProfileName(profile.profile.full_name || "");
    setProfilePhone(profile.profile.phone || "");
    setProfileTimezone(profile.profile.timezone || "Europe/London");
    return profile;
  }, []);

  useEffect(() => {
    let cancelled = false;
    const auth = getSupabaseBrowserClient();
    const { data: { subscription } } = auth.auth.onAuthStateChange((event, nextSession) => {
      if (!cancelled && !nextSession && event === "SIGNED_OUT") {
        router.replace("/business?mode=login");
      }
    });

    const start = async () => {
      try {
        const { data, error: sessionError } = await auth.auth.getSession();
        if (sessionError) throw sessionError;
        if (cancelled) return;
        if (!data.session) {
          router.replace("/business?mode=login");
          return;
        }

        const sessionId = readJwtSessionId(data.session.access_token);
        if (!sessionId) throw new Error("Your sign-in session could not be identified. Sign in again.");

        // The database registry owns the remembered-device setting. Local
        // storage only proves that a non-remembered session is still in this tab.
        const registrationResponse = await fetch("/api/business/session", {
          method: "POST",
          headers: { Authorization: "Bearer " + data.session.access_token, "Content-Type": "application/json" },
          body: JSON.stringify({ newSignIn: false }),
          cache: "no-store"
        });
        const registration = await readJson(registrationResponse);
        if (!registrationResponse.ok) throw new Error(registration.error || "Your browser session could not be verified.");

        const remembered = registration.rememberDevice === true;
        if (!remembered && !hasActiveTabSession(sessionId)) {
          await fetch("/api/business/session", {
            method: "DELETE",
            headers: { Authorization: "Bearer " + data.session.access_token },
            cache: "no-store"
          }).catch(() => undefined);
          forgetBusinessSession(sessionId);
          await auth.auth.signOut({ scope: "local" });
          if (!cancelled) router.replace("/business?mode=login&reason=expired");
          return;
        }

        rememberBusinessSession(sessionId, remembered);
        await loadProfile(data.session.access_token);
      } catch (reason) {
        if (!cancelled) {
          const message = reason instanceof Error ? reason.message : "Unable to open your QuickPay profile.";
          if (/expired|revoked|no longer active|sign in again/i.test(message)) {
            const auth = getSupabaseBrowserClient();
            const { data } = await auth.auth.getSession();
            const sessionId = data.session ? readJwtSessionId(data.session.access_token) : null;
            if (sessionId) forgetBusinessSession(sessionId);
            await auth.auth.signOut({ scope: "local" });
            router.replace("/business?mode=login&reason=expired");
          } else {
            setError(message);
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void start();
    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [loadProfile, router]);

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    if (!profileData) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { data } = await getSupabaseBrowserClient().auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("Your session has expired. Sign in again.");
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: profileName,
          phone: profilePhone,
          timezone: profileTimezone
        }),
        cache: "no-store"
      });
      const result = await readJson(response);
      if (!response.ok) throw new Error(result.error || "Could not save your profile.");
      setProfileData(current => current ? { ...current, profile: result.profile } : current);
      setEditingProfile(false);
      setNotice("Your personal profile has been saved.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save your profile.");
    } finally {
      setBusy(false);
    }
  }

  async function createBusiness(event: FormEvent) {
    event.preventDefault();
    if (!profileData) return;
    if (createStep === 1) {
      setCreateStep(2);
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { data } = await getSupabaseBrowserClient().auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("Your session has expired. Sign in again.");
      const response = await fetch("/api/businesses", {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({
          name: businessForm.name,
          legalName: businessForm.legalName,
          businessType: businessForm.businessType,
          industry: businessForm.industry,
          businessDescription: businessForm.businessDescription,
          companyNumber: businessForm.companyNumber,
          websiteUrl: businessForm.websiteUrl,
          supportEmail: businessForm.supportEmail || profileData.user.email,
          supportPhone: businessForm.supportPhone,
          addressLine1: businessForm.addressLine1,
          addressLine2: businessForm.addressLine2,
          city: businessForm.city,
          postcode: businessForm.postcode
        }),
        cache: "no-store"
      });
      const result = await readJson(response);
      if (!response.ok) throw new Error(result.error || "Could not create your business workspace.");
      const listResponse = await fetch("/api/businesses", {
        headers: { Authorization: "Bearer " + token }, cache: "no-store"
      });
      const listData = await readJson(listResponse);
      if (!listResponse.ok) throw new Error(listData.error || "Your workspace was created, but the list could not be refreshed.");
      setBusinesses(listData.businesses || []);
      setBusinessForm(emptyBusinessForm);
      setCreateStep(1);
      setCreateOpen(false);
      setNotice("Your business workspace has been created. You can open it when you're ready.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not create your business workspace.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    const auth = getSupabaseBrowserClient();
    try {
      const { data } = await auth.auth.getSession();
      const token = data.session?.access_token;
      const sessionId = token ? readJwtSessionId(token) : null;
      if (token) {
        await fetch("/api/business/session", {
          method: "DELETE", headers: { Authorization: "Bearer " + token }, cache: "no-store"
        });
      }
      if (sessionId) forgetBusinessSession(sessionId);
    } finally {
      await auth.auth.signOut({ scope: "local" });
      router.replace("/business?mode=login");
    }
  }

  async function sendPasswordReset() {
    const email = profileData?.user.email;
    if (!email) return;
    setPasswordResetBusy(true);
    setError("");
    setNotice("");
    try {
      const { error: resetError } = await getSupabaseBrowserClient().auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + "/business/reset-password"
      });
      if (resetError) throw resetError;
      setNotice("A password reset link has been sent to " + email + ". Use the link on this same QuickPay address.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not send the password reset email.");
    } finally {
      setPasswordResetBusy(false);
    }
  }

  async function revokeDevice(device: ProfileDevice) {
    if (!profileData) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { data } = await getSupabaseBrowserClient().auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("Your session has expired. Sign in again.");
      const response = await fetch("/api/profile", {
        method: "DELETE",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: device.id }),
        cache: "no-store"
      });
      const result = await readJson(response);
      if (!response.ok) throw new Error(result.error || "Could not revoke this device.");
      if (result.currentSessionRevoked) {
        forgetBusinessSession(readJwtSessionId(token) || "");
        await getSupabaseBrowserClient().auth.signOut({ scope: "local" });
        router.replace("/business?mode=login");
        return;
      }
      const next = await fetch("/api/profile", { headers: { Authorization: "Bearer " + token }, cache: "no-store" });
      const refreshed = await readJson(next);
      if (!next.ok) throw new Error(refreshed.error || "The device was revoked, but the list could not refresh.");
      setProfileData(refreshed as ProfileResponse);
      setNotice("The selected device has been signed out.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not revoke this device.");
    } finally {
      setBusy(false);
    }
  }

  async function signOutOtherDevices() {
    setOtherDevicesBusy(true);
    setError("");
    setNotice("");
    try {
      const { data } = await getSupabaseBrowserClient().auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("Your session has expired. Sign in again.");
      const response = await fetch("/api/profile", {
        method: "DELETE",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ revokeOthers: true }),
        cache: "no-store"
      });
      const result = await readJson(response);
      if (!response.ok) throw new Error(result.error || "Could not sign out the other devices.");
      setProfileData(current => current ? {
        ...current,
        devices: current.devices.filter(device => device.current)
      } : current);
      setNotice(result.revokedCount
        ? `Signed out ${result.revokedCount} other browser session${result.revokedCount===1?"":"s"}.`
        : "There were no other active browser sessions to sign out.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not sign out the other devices.");
    } finally {
      setOtherDevicesBusy(false);
    }
  }

  function downloadAccountData() {
    if (!profileData) return;
    const exportData = {
      product: "QuickPay",
      exportedAt: new Date().toISOString(),
      account: {
        email: profileData.user.email,
        emailVerified: profileData.user.emailVerified,
        joinedAt: profileData.user.joinedAt,
        profile: profileData.profile,
        activeDevices: profileData.devices.map(device => ({
          deviceLabel: device.device_label,
          remembered: device.remember_device,
          createdAt: device.created_at,
          lastSeenAt: device.last_seen_at,
          current: device.current
        }))
      },
      businessWorkspaces: businesses.map(item => ({
        name: item.name,
        slug: item.slug,
        status: item.status,
        role: item.role,
        country: item.country_code,
        currency: item.currency
      }))
    };
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "quickpay-account-export.json";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    setNotice("Your account information export has been prepared.");
  }

  function closeCreate() {
    if (busy) return;
    setCreateOpen(false);
    setCreateStep(1);
    setBusinessForm(emptyBusinessForm);
  }

  if (loading) {
    return (
      <main className="qpp-loading">
        <div className="qpp-loading-mark"><span/></div>
        <strong>Preparing your QuickPay profile</strong>
        <p>Checking your account and saved devices.</p>
      </main>
    );
  }

  return (
    <main className="qpp-page">
      <header className="qpp-topbar">
        <QuickPayBrand href="/" className="qpp-brand"/>
        <div className="qpp-topbar-actions">
          <a className="qpp-back-overview" href="/business/home"><Building2 size={15}/> Project overview <ArrowUpRight size={13}/></a>
          <button type="button" className="qpp-logout" onClick={signOut}><LogOut size={16}/> Sign out</button>
        </div>
      </header>

      <div className="qpp-shell">
        <section className="qpp-hero">
          <div className="qpp-hero-copy">
            <span className="qpp-eyebrow">YOUR QUICKPAY ACCOUNT</span>
            <h1>Welcome back, <em>{displayName}</em></h1>
            <p>Your personal profile is the starting point for every business workspace you belong to.</p>
          </div>
          <div className="qpp-identity-card">
            <div className="qpp-avatar">{initials(profileData?.profile.full_name || "", profileData?.user.email || "")}</div>
            <div className="qpp-identity-copy">
              <strong>{profileData?.profile.full_name || "Complete your profile"}</strong>
              <span>{profileData?.user.email}</span>
              <small className={profileData?.user.emailVerified ? "is-verified" : "is-pending"}>
                {profileData?.user.emailVerified ? <><img className="qpp-custom-status-icon" src="/icons/quickpay-verified.svg" alt="" /> Email verified</> : "Email verification pending"}
              </small>
            </div>
          </div>
        </section>

        {error && <div className="qpp-alert qpp-alert-error" role="alert">{error}<button type="button" onClick={()=>setError("")}><X size={15}/></button></div>}
        {notice && <div className="qpp-alert qpp-alert-success" role="status">{notice}<button type="button" onClick={()=>setNotice("")}><X size={15}/></button></div>}

        <section className="qpp-summary-grid" aria-label="Account summary">
          <article className="qpp-summary-card">
            <span className="qpp-summary-icon"><img className="qpp-custom-summary-icon" src="/icons/quickpay-workspace.svg" alt="" /></span>
            <div><small>BUSINESS WORKSPACES</small><strong>{businesses.length}</strong><span>{businesses.length === 1 ? "Workspace available" : "Workspaces available"}</span></div>
          </article>
          <article className="qpp-summary-card">
            <span className="qpp-summary-icon"><img className="qpp-custom-summary-icon" src="/icons/quickpay-protected.svg" alt="" /></span>
            <div><small>ACCOUNT STATUS</small><strong>{profileData?.user.emailVerified ? "Verified" : "Email pending"}</strong><span>{profileData?.user.emailVerified ? "Your email is confirmed" : "Check your inbox to confirm your email"}</span></div>
          </article>
          <article className="qpp-summary-card">
            <span className="qpp-summary-icon"><Smartphone size={19}/></span>
            <div><small>REGISTERED DEVICES</small><strong>{profileData?.devices.length || 0}</strong><span>{currentDevice?.device_label || "No current browser session"}</span></div>
          </article>
        </section>

        <div className="qpp-account-body">
          <aside className="qpp-account-menu" aria-label="Account menu">
            <span className="qpp-account-menu-label">ACCOUNT MENU</span>
            <nav className="qpp-account-nav" aria-label="Personal account sections">
              <a className={activeAccountSection === "qpp-workspaces" ? "is-active" : ""} href="#qpp-workspaces" onClick={()=>setActiveAccountSection("qpp-workspaces")}><Building2 size={16}/> Overview <ChevronRight size={14}/></a>
              <a className={activeAccountSection === "qpp-personal" ? "is-active" : ""} href="#qpp-personal" onClick={()=>setActiveAccountSection("qpp-personal")}><UserRound size={16}/> Personal details <ChevronRight size={14}/></a>
              <a className={activeAccountSection === "qpp-security" ? "is-active" : ""} href="#qpp-security" onClick={()=>setActiveAccountSection("qpp-security")}><ShieldCheck size={16}/> Security <ChevronRight size={14}/></a>
              <a className={activeAccountSection === "qpp-preferences" ? "is-active" : ""} href="#qpp-preferences" onClick={()=>setActiveAccountSection("qpp-preferences")}><Settings2 size={16}/> Preferences <ChevronRight size={14}/></a>
            </nav>
          </aside>
          <div className="qpp-account-content">
        <div className="qpp-layout">
          <section className="qpp-workspaces" id="qpp-workspaces">
            <div className="qpp-section-heading">
              <div>
                <span className="qpp-overline">YOUR WORKSPACE DIRECTORY</span>
                <h2>Business workspaces</h2>
                <p>Open a workspace or set up a new business for your team.</p>
              </div>
              <button type="button" className="qpp-primary-button" onClick={()=>{setBusinessForm({...emptyBusinessForm,supportEmail:profileData?.user.email || ""});setCreateOpen(true);}}>
                <Plus size={17}/> Create business
              </button>
            </div>

            {businesses.length ? (
              <div className="qpp-business-grid">
                {businesses.map((business,index)=>(
                  <article className="qpp-business-card" key={business.id} style={{animationDelay:(index*55)+"ms"}}>
                    <div className="qpp-business-card-top">
                      <span className="qpp-business-mark" style={{background:business.brand_primary_color || "#405cf5"}}>
                        {business.logo_url ? <img src={business.logo_url} alt={business.name + " logo"} /> : <img className="qpp-business-workspace-icon" src="/icons/quickpay-workspace.svg" alt="" />}
                      </span>
                      <span className={"qpp-status "+(business.status==="active"?"is-active":"is-setup")}>
                        <i/>{business.status==="active"?"Active":"Setup"}
                      </span>
                    </div>
                    <h3>{business.name}</h3>
                    <div className="qpp-business-meta">
                      <span className="qpp-business-role">{niceRole(business.role)}</span>
                      <span className="qpp-business-location"><MapPin size={13}/>{countryName(business.country_code || "GB")}</span>
                      <span className="qpp-business-currency">{business.currency || "GBP"}</span>
                    </div>
                    <div className="qpp-business-card-foot">
                      <span className="qpp-business-slug">{business.slug}</span>
                      <a href={"/business/dashboard?businessId="+encodeURIComponent(business.id)} data-qp-transition>
                        Open workspace <ArrowUpRight size={15}/>
                      </a>
                    </div>
                  </article>
                ))}
                <button type="button" className="qpp-add-business" onClick={()=>{setBusinessForm({...emptyBusinessForm,supportEmail:profileData?.user.email || ""});setCreateOpen(true);}}>
                  <span><Plus size={18}/></span><strong>Add another business</strong><small>Keep each organisation in its own workspace.</small>
                </button>
              </div>
            ) : (
              <div className="qpp-empty-workspaces">
                <div className="qpp-empty-art">
                  <span className="qpp-empty-orbit qpp-orbit-one"/>
                  <span className="qpp-empty-orbit qpp-orbit-two"/>
                  <div><img className="qpp-empty-workspace-icon" src="/icons/quickpay-workspace.svg" alt="" /></div>
                </div>
                <span className="qpp-overline">A GOOD PLACE TO START</span>
                <h3>Your first workspace starts here.</h3>
                <p>Create a business workspace to organise your team, locations, payment QR codes and activity. You can invite colleagues once the basics are in place.</p>
                <button type="button" className="qpp-primary-button" onClick={()=>{setBusinessForm({...emptyBusinessForm,supportEmail:profileData?.user.email || ""});setCreateOpen(true);}}>
                  Create your first business <ArrowRight size={17}/>
                </button>
              </div>
            )}

            <div className="qpp-info-strip">
              <ShieldCheck size={18}/>
              <span><strong>One account. Separate workspaces.</strong> Your personal sign-in stays yours, while every business controls its own team roles and access.</span>
            </div>
          </section>

          <aside className="qpp-sidebar">
            <section className="qpp-panel qpp-profile-panel" id="qpp-personal">
              <div className="qpp-panel-heading">
                <div><span className="qpp-overline">PERSONAL DETAILS</span><h2>Your profile</h2></div>
                {!editingProfile && <button type="button" className="qpp-icon-action" aria-label="Edit personal profile" onClick={()=>setEditingProfile(true)}><Pencil size={15}/></button>}
              </div>
              {editingProfile ? (
                <form className="qpp-profile-form" onSubmit={saveProfile}>
                  <label>Full name<input value={profileName} onChange={e=>setProfileName(e.target.value)} required minLength={2} maxLength={100} autoComplete="name"/></label>
                  <label>Phone number <span>Optional</span><input value={profilePhone} onChange={e=>setProfilePhone(e.target.value)} maxLength={40} type="tel" autoComplete="tel"/></label>
                  <label>Time zone<select value={profileTimezone} onChange={e=>setProfileTimezone(e.target.value)}>
                    {Array.from(new Set([profileTimezone,...timeZones])).map(zone=><option value={zone} key={zone}>{zone.replaceAll("_"," ")}</option>)}
                  </select></label>
                  <div className="qpp-form-actions">
                    <button type="button" className="qpp-secondary-button" onClick={()=>{setEditingProfile(false);setProfileName(profileData?.profile.full_name || "");setProfilePhone(profileData?.profile.phone || "");setProfileTimezone(profileData?.profile.timezone || "Europe/London");}}>Cancel</button>
                    <button type="submit" className="qpp-primary-button" disabled={busy}><Save size={15}/> {busy?"Saving…":"Save profile"}</button>
                  </div>
                </form>
              ) : (
                <div className="qpp-profile-fields">
                  <div><span>Full name</span><strong>{profileData?.profile.full_name || "Add your name"}</strong></div>
                  <div><span>Phone</span><strong>{profileData?.profile.phone || "Not added"}</strong></div>
                  <div><span>Time zone</span><strong>{profileData?.profile.timezone || "Europe/London"}</strong></div>
                  <div><span>Account email</span><strong className="qpp-email-value">{profileData?.user.email}</strong></div>
                </div>
              )}
              <div className="qpp-profile-footer"><span>Member since {profileData?.user.joinedAt ? new Date(profileData.user.joinedAt).toLocaleDateString("en-GB",{month:"short",year:"numeric"}) : "—"}</span><span>Saved to QuickPay</span></div>
            </section>

            <section className="qpp-panel qpp-security-panel" id="qpp-security">
              <div className="qpp-panel-heading">
                <div><span className="qpp-overline">ACCOUNT SECURITY</span><h2>Remembered devices</h2></div>
                <span className="qpp-security-icon"><img className="qpp-protected-icon" src="/icons/quickpay-protected.svg" alt="" /></span>
              </div>
              <p className="qpp-panel-description">Manage browsers that have access to your QuickPay account.</p>
              {currentDevice && (
                <div className="qpp-current-device">
                  <span className="qpp-device-icon"><Smartphone size={17}/></span>
                  <div><strong>{currentDevice.device_label}</strong><small>Current browser · {currentDevice.remember_device?"Remembered device":"Tab-only session"}</small><small className="qpp-device-expiry">Last active {formatDate(currentDevice.last_seen_at)} · Inactivity expiry {formatDate(currentDevice.idle_expires_at)}</small></div>
                  <span className="qpp-current-badge"><i/> Current</span>
                </div>
              )}
              <div className="qpp-device-list">
                {(profileData?.devices || []).filter(device=>!device.current).map(device=>(
                  <div className="qpp-device-row" key={device.id}>
                    <span className="qpp-device-icon"><Globe2 size={16}/></span>
                    <div><strong>{device.device_label}</strong><small>Last active {formatDate(device.last_seen_at)}</small><small className="qpp-device-expiry">{device.remember_device?"Remembered device":"Tab-only session"} · Inactivity expiry {formatDate(device.idle_expires_at)}</small></div>
                    <button type="button" onClick={()=>void revokeDevice(device)} disabled={busy}>Revoke</button>
                  </div>
                ))}
                {!profileData?.devices.some(device=>!device.current) && <p className="qpp-no-devices">No other active devices are linked to your account.</p>}
              </div>
              <div className="qpp-session-note">
                <KeyRound size={15}/>
                <span>Remember this browser keeps this device recognised for up to 30 days. For privacy, use the tab-only option on shared computers.</span>
              </div>
              <div className="qpp-password-management">
                <div><strong>Password</strong><small>Reset your password using a secure email link.</small></div>
                <button type="button" onClick={()=>void sendPasswordReset()} disabled={passwordResetBusy}>
                  <Mail size={14}/>{passwordResetBusy?"Sending…":"Send reset link"}
                </button>
              </div>
              <div className="qpp-security-actions">
                <button type="button" onClick={()=>void signOutOtherDevices()} disabled={otherDevicesBusy || busy}>
                  <LogOut size={14}/>{otherDevicesBusy?"Signing out…":"Sign out other devices"}
                </button>
              </div>
            </section>

            <section className="qpp-panel qpp-preferences-panel" id="qpp-preferences">
              <div className="qpp-panel-heading">
                <div><span className="qpp-overline">ACCOUNT PREFERENCES</span><h2>Language &amp; regional settings</h2></div>
                <span className="qpp-security-icon"><Globe2 size={18}/></span>
              </div>
              <p className="qpp-panel-description">Set the time zone used for your account and keep a copy of your QuickPay information.</p>
              <form className="qpp-profile-form" onSubmit={saveProfile}>
                <label>Interface language
                  <span className="qpp-setting-value">English (United Kingdom) <small>Current available language</small></span>
                </label>
                <label>Time zone
                  <select value={profileTimezone} onChange={e=>setProfileTimezone(e.target.value)}>
                    {Array.from(new Set([profileTimezone,...timeZones])).map(zone=><option value={zone} key={zone}>{zone.replaceAll("_"," ")}</option>)}
                  </select>
                </label>
                <div className="qpp-time-preview">
                  <span>Current local time</span>
                  <strong>{formatTimeInZone(profileTimezone)}</strong>
                </div>
                <button type="submit" className="qpp-primary-button" disabled={busy}>
                  <Save size={15}/>{busy?"Saving…":"Save preferences"}
                </button>
              </form>
              <div className="qpp-preferences-divider"/>
              <div className="qpp-export-row">
                <div><strong>Download your account information</strong><small>Export your personal profile, active devices and business workspace list as a JSON file.</small></div>
                <button type="button" className="qpp-secondary-button" onClick={downloadAccountData}><ArrowDownToLine size={14}/> Export data</button>
              </div>
            </section>
          </aside>
        </div>
          </div>
        </div>

        <footer className="qpp-footer">
          <span>QUICKPAY <i/> PERSONAL ACCOUNT</span>
          <a href="/help">Need help? <ExternalLink size={13}/></a>
        </footer>
      </div>

      {createOpen && (
        <div className="qpp-modal-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)closeCreate();}}>
          <section className="qpp-create-modal" role="dialog" aria-modal="true" aria-labelledby="qpp-create-title">
            <div className="qpp-modal-heading">
              <div><span className="qpp-overline">NEW BUSINESS WORKSPACE</span><h2 id="qpp-create-title">Set up your business</h2><p>Start with the essentials. You can add locations and invite your team afterwards.</p></div>
              <button type="button" className="qpp-icon-action" onClick={closeCreate} aria-label="Close"><X size={18}/></button>
            </div>
            <div className="qpp-stepper"><span className={createStep===1?"is-current":"is-complete"}><i>{createStep===1?"1":<Check size={13}/>}</i> Business details</span><b/><span className={createStep===2?"is-current":""}><i>2</i> Customer contact</span></div>
            <form className="qpp-create-form" onSubmit={createBusiness}>
              {createStep===1 ? (
                <>
                  <div className="qpp-form-grid">
                    <label>Trading name <b>Required</b><input value={businessForm.name} onChange={e=>setBusinessForm({...businessForm,name:e.target.value})} required minLength={2} maxLength={120} placeholder="e.g. Northside Coffee"/></label>
                    <label>Legal business name <b>Required</b><input value={businessForm.legalName} onChange={e=>setBusinessForm({...businessForm,legalName:e.target.value})} required minLength={2} maxLength={160} placeholder="As shown on official records"/></label>
                    <label>Business structure <b>Required</b><select value={businessForm.businessType} onChange={e=>setBusinessForm({...businessForm,businessType:e.target.value})}>
                      <option value="sole_trader">Sole trader</option><option value="limited_company">Limited company</option><option value="partnership">Partnership</option><option value="llp">Limited liability partnership</option><option value="charity">Charity / non-profit</option><option value="other">Other</option>
                    </select></label>
                    <label>Industry <b>Required</b><select value={businessForm.industry} onChange={e=>setBusinessForm({...businessForm,industry:e.target.value})}>
                      {["Retail","Hospitality","Food & drink","Professional services","Beauty & personal care","Trades & home services","Online business","Other"].map(item=><option key={item}>{item}</option>)}
                    </select></label>
                    <label className="qpp-wide-field">What does the business do? <b>Required</b><textarea value={businessForm.businessDescription} onChange={e=>setBusinessForm({...businessForm,businessDescription:e.target.value})} required minLength={20} maxLength={500} rows={4} placeholder="Describe the products or services your business provides."/></label>
                    <label>Companies House number <span>Optional</span><input value={businessForm.companyNumber} onChange={e=>setBusinessForm({...businessForm,companyNumber:e.target.value})} maxLength={32} placeholder="If registered"/></label>
                    <label>Website <span>Optional</span><input type="url" value={businessForm.websiteUrl} onChange={e=>setBusinessForm({...businessForm,websiteUrl:e.target.value})} placeholder="https://example.co.uk"/></label>
                  </div>
                </>
              ) : (
                <div className="qpp-form-grid">
                  <label className="qpp-wide-field">Customer contact email <b>Required</b><input type="email" value={businessForm.supportEmail} onChange={e=>setBusinessForm({...businessForm,supportEmail:e.target.value})} required maxLength={254} placeholder={profileData?.user.email}/><small>Use an address customers can contact about their payments.</small></label>
                  <label>Business phone <span>Optional</span><input type="tel" value={businessForm.supportPhone} onChange={e=>setBusinessForm({...businessForm,supportPhone:e.target.value})} maxLength={40}/></label>
                  <label>Address line 1 <span>Optional</span><input value={businessForm.addressLine1} onChange={e=>setBusinessForm({...businessForm,addressLine1:e.target.value})} maxLength={160}/></label>
                  <label>Address line 2 <span>Optional</span><input value={businessForm.addressLine2} onChange={e=>setBusinessForm({...businessForm,addressLine2:e.target.value})} maxLength={160}/></label>
                  <label>Town or city <span>Optional</span><input value={businessForm.city} onChange={e=>setBusinessForm({...businessForm,city:e.target.value})} maxLength={100}/></label>
                  <label>Postcode <span>Optional</span><input value={businessForm.postcode} onChange={e=>setBusinessForm({...businessForm,postcode:e.target.value})} maxLength={24}/></label>
                </div>
              )}
              <div className="qpp-modal-foot">
                <span>{createStep===1?"Step 1 of 2 · Business identity":"Step 2 of 2 · Customer contact"}</span>
                <div>
                  {createStep===2 && <button type="button" className="qpp-secondary-button" onClick={()=>setCreateStep(1)} disabled={busy}>Back</button>}
                  <button type="submit" className="qpp-primary-button" disabled={busy}>{busy?"Saving…":createStep===1?"Continue":"Create workspace"} <ArrowRight size={16}/></button>
                </div>
              </div>
              <p className="qpp-modal-disclaimer">This creates a QuickPay workspace only. It does not register a legal business or activate payment processing.</p>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}
