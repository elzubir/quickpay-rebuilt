"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowDownToLine, ArrowUpRight, Building2, Check, ChevronDown, CircleHelp,
  CreditCard, LayoutDashboard, LogOut, Palette, Plus, QrCode, Receipt, Settings2,
  ShieldCheck, Store, Users, Wallet, X
} from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import QuickPayBrand from "@/components/QuickPayBrand";
import "../business.css";

type Business = {
  id: string; name: string; slug: string; status: string; role: string;
  logo_url?: string | null; brand_primary_color?: string; brand_accent_color?: string;\n  support_email?: string | null; support_phone?: string | null;
};
type TaxSettings = {
  tax_country_code: string; registration_status: "not_registered" | "pending" | "registered";
  registration_id_last4: string | null; tax_behavior: "exclusive" | "inclusive"; automatic_tax_enabled: boolean;
};
type StaffMember = {
  id: string; display_name: string; active: boolean; created_at: string;
  qr: { public_token: string; active: boolean } | null;
};
type Overview = {
  business: Business; role: string; tax: TaxSettings;
  providers: { provider: string; connection_status: string; details_submitted: boolean; charges_enabled: boolean; payouts_enabled: boolean; tax_enabled: boolean; livemode: boolean }[];
  metrics: { activeStaff: number; activeQrCodes: number; transactions: number; locations: { id: string; name: string; city: string | null; postcode: string | null; is_default: boolean }[] };
};
type PaymentRow = {
  id: string; amountPence: number; subtotalPence: number; taxAmountPence: number; totalAmountPence: number;
  refundedPence: number; currency: string; status: string; reference: string | null; staffName: string;
  customerEmail: string | null; paidAt: string | null; createdAt: string;
};

const tabs = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "team", label: "Staff & QR codes", icon: Users },
  { id: "payments", label: "Payments", icon: Receipt },
  { id: "tax", label: "Tax settings", icon: Wallet },
  { id: "settings", label: "Business profile", icon: Settings2 }
] as const;
type TabId = typeof tabs[number]["id"];

function currency(pence: number) {
  return (pence / 100).toLocaleString("en-GB", { style: "currency", currency: "GBP" });
}

export default function BusinessDashboardPage() {
  const router = useRouter();
  const [session, setSession] = useState<{ access_token: string } | null>(null);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [business, setBusiness] = useState<Business | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [paymentSummary, setPaymentSummary] = useState({ transactionCount: 0, grossPence: 0, refundedPence: 0, taxRecordedPence: 0 });
  const [tab, setTab] = useState<TabId>("overview");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [newBusinessName, setNewBusinessName] = useState("");
  const [staffName, setStaffName] = useState("");
  const [staffPin, setStaffPin] = useState("");
  const [profileName, setProfileName] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [primaryColor, setPrimaryColor] = useState("#6B55E8");
  const [accentColor, setAccentColor] = useState("#20B486");
  const [supportEmail, setSupportEmail] = useState("");
  const [supportPhone, setSupportPhone] = useState("");
  const [registrationStatus, setRegistrationStatus] = useState<TaxSettings["registration_status"]>("not_registered");
  const [registrationLast4, setRegistrationLast4] = useState("");
  const [taxBehavior, setTaxBehavior] = useState<TaxSettings["tax_behavior"]>("exclusive");
  const [qrPreview, setQrPreview] = useState<StaffMember | null>(null);

  const requestHeaders = useCallback((token: string, businessId?: string) => ({
    Authorization: "Bearer " + token,
    ...(businessId ? { "x-business-id": businessId } : {})
  }), []);

  const loadBusiness = useCallback(async (token: string, businessId: string) => {
    const headers = requestHeaders(token, businessId);
    const [overviewResponse, teamResponse, paymentsResponse] = await Promise.all([
      fetch("/api/businesses/current", { headers }),
      fetch("/api/businesses/team", { headers }),
      fetch("/api/businesses/payments", { headers })
    ]);
    const [overviewData, teamData, paymentsData] = await Promise.all([overviewResponse.json(), teamResponse.json(), paymentsResponse.json()]);
    if (!overviewResponse.ok) throw new Error(overviewData.error || "Unable to load this business.");
    if (!teamResponse.ok) throw new Error(teamData.error || "Unable to load the staff team.");
    if (!paymentsResponse.ok) throw new Error(paymentsData.error || "Unable to load business payments.");
    setOverview(overviewData);
    setBusiness({ ...overviewData.business, role: overviewData.role });
    setStaff(teamData.staff || []);
    setPayments(paymentsData.payments || []);
    setPaymentSummary(paymentsData.summary || { transactionCount: 0, grossPence: 0, refundedPence: 0, taxRecordedPence: 0 });
    setProfileName(overviewData.business.name || "");
    setLogoUrl(overviewData.business.logo_url || "");
    setPrimaryColor(overviewData.business.brand_primary_color || "#6B55E8");
    setAccentColor(overviewData.business.brand_accent_color || "#20B486");
    setSupportEmail(overviewData.business.support_email || "");
    setSupportPhone(overviewData.business.support_phone || "");
    setRegistrationStatus(overviewData.tax.registration_status || "not_registered");
    setRegistrationLast4(overviewData.tax.registration_id_last4 || "");
    setTaxBehavior(overviewData.tax.tax_behavior || "exclusive");
  }, [requestHeaders]);

  const refreshBusinesses = useCallback(async (token: string, preferredId?: string) => {
    const response = await fetch("/api/businesses", { headers: requestHeaders(token) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to load your workspaces.");
    const list: Business[] = data.businesses || [];
    setBusinesses(list);
    const selected = list.find(item => item.id === preferredId) || list[0] || null;
    setBusiness(selected);
    if (selected) await loadBusiness(token, selected.id);
    else setOverview(null);
  }, [loadBusiness, requestHeaders]);

  useEffect(() => {
    let cancelled = false;
    const auth = getSupabaseBrowserClient();
    const { data: { subscription } } = auth.auth.onAuthStateChange((event, nextSession) => {
      if (cancelled) return;
      setSession(nextSession ? { access_token: nextSession.access_token } : null);
      if (!nextSession && event === "SIGNED_OUT") router.replace("/business?mode=login");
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
        setSession({ access_token: data.session.access_token });
        await refreshBusinesses(data.session.access_token);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Unable to open the dashboard.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void start();
    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [refreshBusinesses, router]);

  async function createBusiness(event: FormEvent) {
    event.preventDefault();
    if (!session) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/businesses", {
        method: "POST",
        headers: { ...requestHeaders(session.access_token), "Content-Type": "application/json" },
        body: JSON.stringify({ name: newBusinessName })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not create your workspace.");
      setNewBusinessName("");
      await refreshBusinesses(session.access_token, data.business.id);
      setNotice("Your business workspace is ready.");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not create your workspace."); }
    finally { setBusy(false); }
  }

  async function changeBusiness(id: string) {
    if (!session) return;
    setBusy(true); setError(""); setNotice("");
    try { await loadBusiness(session.access_token, id); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to switch business."); }
    finally { setBusy(false); }
  }

  async function inviteStaff(event: FormEvent) {
    event.preventDefault();
    if (!session || !business) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/businesses/team", {
        method: "POST",
        headers: { ...requestHeaders(session.access_token, business.id), "Content-Type": "application/json" },
        body: JSON.stringify({ displayName: staffName, pin: staffPin })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not add this staff member.");
      setStaffName(""); setStaffPin("");
      await loadBusiness(session.access_token, business.id);
      setNotice("Staff account and individual QR code created.");
      setQrPreview(data.staff);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not add staff."); }
    finally { setBusy(false); }
  }

  async function toggleStaff(person: StaffMember) {
    if (!session || !business) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/businesses/team", {
        method: "PATCH",
        headers: { ...requestHeaders(session.access_token, business.id), "Content-Type": "application/json" },
        body: JSON.stringify({ staffId: person.id, active: !person.active })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update staff access.");
      await loadBusiness(session.access_token, business.id);
      setNotice(person.active ? "Staff access has been paused." : "Staff access has been reactivated.");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not update staff access."); }
    finally { setBusy(false); }
  }

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    if (!session || !business) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/businesses/current", {
        method: "PATCH",
        headers: { ...requestHeaders(session.access_token, business.id), "Content-Type": "application/json" },
        body: JSON.stringify({ name: profileName, logoUrl: logoUrl || null, primaryColor, accentColor, supportEmail, supportPhone })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save your business profile.");
      setNotice("Business profile saved.");
      await refreshBusinesses(session.access_token, business.id);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save business profile."); }
    finally { setBusy(false); }
  }

  async function saveTax(event: FormEvent) {
    event.preventDefault();
    if (!session || !business) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/businesses/tax", {
        method: "PATCH",
        headers: { ...requestHeaders(session.access_token, business.id), "Content-Type": "application/json" },
        body: JSON.stringify({ registrationStatus, registrationIdLast4: registrationLast4, taxBehavior })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save tax settings.");
      setNotice(data.message || "Tax settings saved.");
      await loadBusiness(session.access_token, business.id);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save tax settings."); }
    finally { setBusy(false); }
  }

  async function signOut() {
    await getSupabaseBrowserClient().auth.signOut();
    router.replace("/business");
  }

  const provider = useMemo(() => overview?.providers.find(item => item.provider === "stripe") || null, [overview]);
  const isManager = business?.role === "manager";
  const canManageTax = business?.role === "owner";

  if (loading) return <main className="qp-dashboard-loading"><div className="qp-spinner"/><span>Opening your business workspace…</span></main>;

  return (
    <main className="qp-dashboard-shell">
      <aside className="qp-sidebar">
        <QuickPayBrand inverted className="qp-rocket-launch" />
        <div className="qp-sidebar-label">WORKSPACE</div>
        <div className="qp-side-business"><span className="qp-side-business-icon"><Building2 size={17}/></span><div><strong>{business?.name || "New business"}</strong><small>Business account</small></div></div>
        <nav className="qp-side-nav" aria-label="Business navigation">
          {tabs.map(item => <button key={item.id} className={tab===item.id?"active":""} onClick={()=>{setTab(item.id);setQrPreview(null);}}><item.icon size={17}/>{item.label}</button>)}
        </nav>
        <div className="qp-sidebar-bottom">
          <div className="qp-help-box"><CircleHelp size={17}/><strong>Need a hand?</strong><span>Business tools are being built in stages. Payment activation is not yet available.</span></div>
          <button className="qp-signout" onClick={signOut}><LogOut size={16}/> Sign out</button>
        </div>
      </aside>

      <section className="qp-dashboard-main">
        <header className="qp-dashboard-topbar">
          <div className="qp-mobile-brand"><QuickPayBrand compact className="qp-rocket-launch" /></div>
          <div className="qp-topbar-right">
            {businesses.length>1 && <label className="qp-business-select"><span>Business</span><select value={business?.id || ""} onChange={e=>void changeBusiness(e.target.value)}>{businesses.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select><ChevronDown size={14}/></label>}
            <span className="qp-account-pill"><span/> {business?.role || "owner"}</span>
          </div>
        </header>

        <div className="qp-dashboard-content">
          {error && <div className="qp-alert qp-alert-error">{error}<button onClick={()=>setError("")}><X size={15}/></button></div>}
          {notice && <div className="qp-alert qp-alert-success">{notice}<button onClick={()=>setNotice("")}><X size={15}/></button></div>}

          {!business ? (
            <section className="qp-create-workspace">
              <div className="qp-section-icon"><Building2 size={22}/></div>
              <span className="qp-eyebrow"><span/> YOUR FIRST STEP</span>
              <h1>Create your business workspace</h1>
              <p>Add the name customers and staff will see. You can customise the profile and invite your team next.</p>
              <form onSubmit={createBusiness}>
                <label>Business name<input value={newBusinessName} onChange={e=>setNewBusinessName(e.target.value)} required minLength={2} maxLength={120} placeholder="e.g. Northside Coffee"/></label>
                <button className="qp-primary-button" type="submit" disabled={busy}>Create business <ArrowUpRight size={17}/></button>
              </form>
            </section>
          ) : (
            <>
              <div className="qp-page-heading">
                <div><span className="qp-eyebrow"><span/> BUSINESS WORKSPACE</span><h1>{tabs.find(item=>item.id===tab)?.label}</h1><p>Manage your team, business details and payment setup from one place.</p></div>
                <div className={"qp-status-chip "+(business.status==="active"?"ready":"setup")}><span/>{business.status==="active"?"Active workspace":"Setup in progress"}</div>
              </div>

              {tab==="overview" && <>
                <div className="qp-metric-grid">
                  <article className="qp-metric-card"><span className="qp-metric-icon purple"><Users size={18}/></span><small>Active staff</small><strong>{overview?.metrics.activeStaff ?? 0}</strong><em>Across this business</em></article>
                  <article className="qp-metric-card"><span className="qp-metric-icon green"><QrCode size={18}/></span><small>Active QR codes</small><strong>{overview?.metrics.activeQrCodes ?? 0}</strong><em>One per staff member</em></article>
                  <article className="qp-metric-card"><span className="qp-metric-icon blue"><CreditCard size={18}/></span><small>Recorded payments</small><strong>{overview?.metrics.transactions ?? 0}</strong><em>Verified payment ledger</em></article>
                  <article className="qp-metric-card"><span className="qp-metric-icon amber"><Store size={18}/></span><small>Locations</small><strong>{overview?.metrics.locations.length ?? 0}</strong><em>Business locations</em></article>
                </div>

                <div className="qp-content-grid">
                  <section className="qp-panel qp-provider-panel">
                    <div className="qp-panel-head"><div><span className="qp-eyebrow">PAYMENT SETUP</span><h2>Connect your payment account</h2></div><span className="qp-badge pending">Not connected</span></div>
                    <div className="qp-provider-brand"><span><CreditCard size={23}/></span><div><strong>Business payment provider</strong><small>Your business must receive payments through its own provider account.</small></div></div>
                    <div className="qp-provider-note"><ShieldCheck size={17}/><p>QuickPay is not collecting or holding business payments. Provider onboarding will be enabled after the platform's legal ownership and payment-provider approval are in place.</p></div>
                    <button className="qp-secondary-button" disabled>Provider connection not enabled yet</button>
                  </section>
                  <section className="qp-panel">
                    <div className="qp-panel-head"><div><span className="qp-eyebrow">TAX PROFILE</span><h2>Automatic tax</h2></div><span className={"qp-badge "+(overview?.tax.automatic_tax_enabled?"ready":"pending")}>{overview?.tax.automatic_tax_enabled?"Enabled":"Not active"}</span></div>
                    <p className="qp-panel-copy">Your tax registration and price treatment are saved here. Automatic calculation will only turn on after your business payment account and tax setup have been verified.</p>
                    <div className="qp-info-row"><span>Registration</span><strong>{(overview?.tax.registration_status || "not_registered").replace("_"," ")}</strong></div>
                    <div className="qp-info-row"><span>Price display</span><strong>{overview?.tax.tax_behavior==="inclusive"?"Tax included":"Tax added at checkout"}</strong></div>
                    <button className="qp-text-button" onClick={()=>setTab("tax")}>Review tax settings <ArrowUpRight size={15}/></button>
                  </section>
                </div>

                <section className="qp-panel qp-setup-panel">
                  <div><span className="qp-eyebrow">GETTING STARTED</span><h2>Your business setup</h2><p>Complete these steps before accepting payments.</p></div>
                  <div className="qp-setup-list">
                    <div className="done"><span><Check size={15}/></span><div><strong>Create your business workspace</strong><small>Your workspace is ready.</small></div><b>Done</b></div>
                    <div className={overview?.metrics.activeStaff?"done":""}><span>{overview?.metrics.activeStaff?<Check size={15}/>:<Users size={15}/>}</span><div><strong>Add your staff</strong><small>Give every staff member their own QR code.</small></div><button onClick={()=>setTab("team")}>{overview?.metrics.activeStaff?"Manage":"Set up"}</button></div>
                    <div className={overview?.tax.registration_status==="registered"?"done":""}><span>{overview?.tax.registration_status==="registered"?<Check size={15}/>:<Wallet size={15}/>}</span><div><strong>Record your tax status</strong><small>Choose how your business handles tax.</small></div><button onClick={()=>setTab("tax")}>Review</button></div>
                    <div><span><CreditCard size={15}/></span><div><strong>Connect a payment provider</strong><small>Waiting for platform onboarding approval.</small></div><b>Pending</b></div>
                  </div>
                </section>
              </>}

              {tab==="team" && <section className="qp-panel">
                <div className="qp-panel-head"><div><span className="qp-eyebrow">TEAM MANAGEMENT</span><h2>Your staff</h2><p className="qp-panel-copy">Each employee receives a private staff login and a unique QR code for attribution.</p></div><span className="qp-badge ready">{staff.length} staff</span></div>
                {!isManager && <form className="qp-inline-form" onSubmit={inviteStaff}>
                  <label>Staff name<input value={staffName} onChange={e=>setStaffName(e.target.value)} required maxLength={100} placeholder="Full name"/></label>
                  <label>Temporary PIN<input value={staffPin} onChange={e=>setStaffPin(e.target.value)} required inputMode="numeric" minLength={6} maxLength={10} pattern="[0-9]{6,10}" placeholder="6–10 digits"/></label>
                  <button className="qp-primary-button" type="submit" disabled={busy}><Plus size={17}/> Add staff</button>
                </form>}
                {staff.length===0 ? <div className="qp-empty-state"><Users size={25}/><strong>No staff added yet</strong><span>Add your first employee to create their individual QR code.</span></div> :
                  <div className="qp-staff-grid">{staff.map(person=><article className="qp-staff-card" key={person.id}>
                    <div className="qp-staff-top"><span className="qp-avatar">{person.display_name.slice(0,1).toUpperCase()}</span><span className={"qp-badge "+(person.active?"ready":"paused")}>{person.active?"Active":"Paused"}</span></div>
                    <h3>{person.display_name}</h3><p>Staff member · Added {new Date(person.created_at).toLocaleDateString("en-GB")}</p>
                    {person.qr?.active ? <button className="qp-secondary-button" onClick={()=>setQrPreview(person)}><QrCode size={16}/> View individual QR</button> : <span className="qp-muted-label">QR unavailable</span>}
                    {!isManager && <button className="qp-staff-toggle" disabled={busy} onClick={()=>void toggleStaff(person)}>{person.active?"Pause access":"Reactivate access"}</button>}
                  </article>)}</div>}
              </section>}

              {tab==="payments" && <section className="qp-panel">
                <div className="qp-panel-head"><div><span className="qp-eyebrow">PAYMENT ACTIVITY</span><h2>Business transactions</h2><p className="qp-panel-copy">Only transactions assigned to this business are shown. Provider confirmations are required before a payment is recorded.</p></div><span className="qp-badge pending">Read-only ledger</span></div>
                <div className="qp-payment-summary">
                  <article><small>Recorded transactions</small><strong>{paymentSummary.transactionCount}</strong></article>
                  <article><small>Gross processed</small><strong>{currency(paymentSummary.grossPence)}</strong></article>
                  <article><small>Refunded</small><strong>{currency(paymentSummary.refundedPence)}</strong></article>
                  <article><small>Tax recorded</small><strong>{currency(paymentSummary.taxRecordedPence)}</strong></article>
                </div>
                {payments.length===0 ? <div className="qp-empty-state"><Receipt size={25}/><strong>No payments recorded yet</strong><span>Payments will appear here after the business payment provider is connected and verified.</span></div> :
                  <div className="qp-table-wrap"><table className="qp-payments-table"><thead><tr><th>Payment</th><th>Staff member</th><th>Subtotal</th><th>Tax</th><th>Total</th><th>Status</th><th>Date</th></tr></thead><tbody>
                    {payments.map(payment=><tr key={payment.id}>
                      <td><strong>{payment.reference || "Service payment"}</strong><small>{payment.customerEmail || "No receipt email"}</small></td>
                      <td>{payment.staffName}</td><td>{currency(payment.subtotalPence)}</td><td>{currency(payment.taxAmountPence)}</td><td><strong>{currency(payment.totalAmountPence)}</strong></td>
                      <td><span className={"qp-payment-status "+(payment.status==="paid"?"paid":payment.status==="refunded"?"refunded":"pending")}>{payment.status.replace("_"," ")}</span></td>
                      <td>{new Date(payment.paidAt || payment.createdAt).toLocaleDateString("en-GB")}</td>
                    </tr>)}
                  </tbody></table></div>}
              </section>}

              {tab==="tax" && <section className="qp-panel qp-form-panel">
                <div className="qp-panel-head"><div><span className="qp-eyebrow">TAX CONFIGURATION</span><h2>Tax registration</h2><p className="qp-panel-copy">Save your business's tax position. QuickPay will not assume every business must charge VAT.</p></div><span className={"qp-badge "+(overview?.tax.automatic_tax_enabled?"ready":"pending")}>{overview?.tax.automatic_tax_enabled?"Automatic tax active":"Automatic tax inactive"}</span></div>
                <form className="qp-settings-form" onSubmit={saveTax}>
                  <label>Business tax registration<select value={registrationStatus} onChange={e=>setRegistrationStatus(e.target.value as TaxSettings["registration_status"])}><option value="not_registered">Not registered</option><option value="pending">Registration pending</option><option value="registered">Registered</option></select></label>
                  <label>Registration reference — final four characters<input value={registrationLast4} onChange={e=>setRegistrationLast4(e.target.value)} maxLength={4} placeholder="Optional; do not enter the full number"/></label>
                  <label>How are your prices displayed?<select value={taxBehavior} onChange={e=>setTaxBehavior(e.target.value as TaxSettings["tax_behavior"])}><option value="exclusive">Tax added to the displayed price</option><option value="inclusive">Displayed price already includes tax</option></select></label>
                  <div className="qp-tax-explainer"><ShieldCheck size={19}/><div><strong>Automatic calculation is not active yet</strong><p>These settings only record your preferences. Tax calculation and the customer-facing breakdown will be activated once the connected business account, tax registrations and product tax treatment are verified with the payment provider.</p></div></div>
                  <button className="qp-primary-button" type="submit" disabled={busy || !canManageTax}>Save tax settings <ArrowUpRight size={17}/></button>
                </form>
              </section>}

              {tab==="settings" && <section className="qp-panel qp-form-panel">
                <div className="qp-panel-head"><div><span className="qp-eyebrow">BUSINESS IDENTITY</span><h2>Customise your profile</h2><p className="qp-panel-copy">These details will be used on your business workspace and future customer payment pages.</p></div><span className="qp-section-icon"><Palette size={19}/></span></div>
                <form className="qp-settings-form" onSubmit={saveProfile}>
                  <label>Business name<input value={profileName} onChange={e=>setProfileName(e.target.value)} required maxLength={120}/></label>
                  <label>Logo image URL<input type="url" value={logoUrl} onChange={e=>setLogoUrl(e.target.value)} placeholder="https://…"/></label>
                  <div className="qp-color-fields"><label>Primary brand colour<input type="color" value={primaryColor} onChange={e=>setPrimaryColor(e.target.value)}/></label><label>Accent colour<input type="color" value={accentColor} onChange={e=>setAccentColor(e.target.value)}/></label></div>
                  <label>Customer support email<input type="email" value={supportEmail} onChange={e=>setSupportEmail(e.target.value)} placeholder="support@yourbusiness.co.uk"/></label>
                  <label>Customer support phone<input value={supportPhone} onChange={e=>setSupportPhone(e.target.value)} maxLength={40} placeholder="Optional contact number"/></label>
                  <button className="qp-primary-button" type="submit" disabled={busy || isManager}>Save business profile <ArrowUpRight size={17}/></button>
                </form>
              </section>}
            </>
          )}
        </div>
      </section>

      {qrPreview && <div className="qp-modal-backdrop" role="presentation" onClick={()=>setQrPreview(null)}><section className="qp-qr-modal" role="dialog" aria-modal="true" aria-label="Staff QR code" onClick={e=>e.stopPropagation()}>
        <button className="qp-modal-close" onClick={()=>setQrPreview(null)} aria-label="Close"><X size={18}/></button>
        <span className="qp-eyebrow">INDIVIDUAL STAFF QR</span><h2>{qrPreview.display_name}</h2>
        <div className="qp-qr-canvas"><QRCodeSVG value={typeof window!=="undefined" && qrPreview.qr ? window.location.origin+"/pay/"+qrPreview.qr.public_token : "QuickPay"} size={220} level="H" includeMargin/></div>
        <p>Customers can scan this code to open this staff member's business payment profile.</p>
        <button className="qp-secondary-button" onClick={()=>{const url=window.location.origin+"/pay/"+qrPreview.qr?.public_token;void navigator.clipboard.writeText(url).then(()=>setNotice("QR link copied."));}}><ArrowDownToLine size={16}/> Copy QR link</button>
        <small>Payments are not active until the business payment account is connected and approved.</small>
      </section></div>}
    </main>
  );
}
