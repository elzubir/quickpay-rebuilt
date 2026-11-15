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
import "./dashboard.css";

type Business = {
  id: string; name: string; legal_name?: string | null; business_type?: string; industry?: string | null;
  website_url?: string | null; company_number?: string | null; slug: string; status: string; role: string;
  logo_url?: string | null; brand_primary_color?: string; brand_accent_color?: string;
  support_email?: string | null; support_phone?: string | null;
};
type TaxSettings = {
  tax_country_code: string; registration_status: "not_registered" | "pending" | "registered";
  registration_id_last4: string | null; tax_behavior: "exclusive" | "inclusive"; vat_scheme?: string | null; automatic_tax_enabled: boolean;
};
type StaffMember = {
  id: string; display_name: string; email?: string | null; phone?: string | null; job_title?: string | null; active: boolean; created_at: string;
  qr: { public_token: string; active: boolean } | null;
};
type Overview = {
  business: Business; role: string; tax: TaxSettings;
  providers: { provider: string; connection_status: string; details_submitted: boolean; charges_enabled: boolean; payouts_enabled: boolean; tax_enabled: boolean; livemode: boolean }[];
  metrics: { activeStaff: number; activeQrCodes: number; transactions: number; locations: { id: string; name: string; address_line_1: string | null; address_line_2: string | null; city: string | null; postcode: string | null; country_code: string; is_default: boolean }[] };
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
  const [newBusinessLegalName, setNewBusinessLegalName] = useState("");
  const [newBusinessType, setNewBusinessType] = useState("sole_trader");
  const [newBusinessIndustry, setNewBusinessIndustry] = useState("Retail");
  const [newBusinessEmail, setNewBusinessEmail] = useState("");
  const [newBusinessPhone, setNewBusinessPhone] = useState("");
  const [newBusinessWebsite, setNewBusinessWebsite] = useState("");
  const [newBusinessCompanyNumber, setNewBusinessCompanyNumber] = useState("");
  const [newBusinessAddress1, setNewBusinessAddress1] = useState("");
  const [newBusinessAddress2, setNewBusinessAddress2] = useState("");
  const [newBusinessCity, setNewBusinessCity] = useState("");
  const [newBusinessPostcode, setNewBusinessPostcode] = useState("");
  const [staffName, setStaffName] = useState("");
  const [staffEmail, setStaffEmail] = useState("");
  const [staffPhone, setStaffPhone] = useState("");
  const [staffJobTitle, setStaffJobTitle] = useState("");
  const [staffPin, setStaffPin] = useState("");
  const [profileName, setProfileName] = useState("");
  const [profileLegalName, setProfileLegalName] = useState("");
  const [profileBusinessType, setProfileBusinessType] = useState("sole_trader");
  const [profileIndustry, setProfileIndustry] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [companyNumber, setCompanyNumber] = useState("");
  const [addressLine1, setAddressLine1] = useState("");
  const [addressLine2, setAddressLine2] = useState("");
  const [city, setCity] = useState("");
  const [postcode, setPostcode] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [primaryColor, setPrimaryColor] = useState("#10212B");
  const [accentColor, setAccentColor] = useState("#C9FB69");
  const [supportEmail, setSupportEmail] = useState("");
  const [supportPhone, setSupportPhone] = useState("");
  const [registrationStatus, setRegistrationStatus] = useState<TaxSettings["registration_status"]>("not_registered");
  const [registrationLast4, setRegistrationLast4] = useState("");
  const [taxBehavior, setTaxBehavior] = useState<TaxSettings["tax_behavior"]>("exclusive");
  const [vatScheme, setVatScheme] = useState("");
  const [paymentSearch, setPaymentSearch] = useState("");
  const [paymentStatusFilter, setPaymentStatusFilter] = useState("all");
  const [paymentRange, setPaymentRange] = useState("all");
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
    setProfileLegalName(overviewData.business.legal_name || "");
    setProfileBusinessType(overviewData.business.business_type || "sole_trader");
    setProfileIndustry(overviewData.business.industry || "");
    setWebsiteUrl(overviewData.business.website_url || "");
    setCompanyNumber(overviewData.business.company_number || "");
    const primaryLocation = (overviewData.metrics.locations || []).find((location: { is_default: boolean }) => location.is_default) || overviewData.metrics.locations?.[0];
    setAddressLine1(primaryLocation?.address_line_1 || "");
    setAddressLine2(primaryLocation?.address_line_2 || "");
    setCity(primaryLocation?.city || "");
    setPostcode(primaryLocation?.postcode || "");
    setLogoUrl(overviewData.business.logo_url || "");
    setPrimaryColor(overviewData.business.brand_primary_color || "#10212B");
    setAccentColor(overviewData.business.brand_accent_color || "#C9FB69");
    setSupportEmail(overviewData.business.support_email || "");
    setSupportPhone(overviewData.business.support_phone || "");
    setRegistrationStatus(overviewData.tax.registration_status || "not_registered");
    setRegistrationLast4(overviewData.tax.registration_id_last4 || "");
    setTaxBehavior(overviewData.tax.tax_behavior || "exclusive");
    setVatScheme(overviewData.tax.vat_scheme || "");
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
        body: JSON.stringify({
          name: newBusinessName, legalName: newBusinessLegalName, businessType: newBusinessType,
          industry: newBusinessIndustry, supportEmail: newBusinessEmail, supportPhone: newBusinessPhone,
          websiteUrl: newBusinessWebsite, companyNumber: newBusinessCompanyNumber,
          addressLine1: newBusinessAddress1, addressLine2: newBusinessAddress2,
          city: newBusinessCity, postcode: newBusinessPostcode
        })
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
        body: JSON.stringify({ displayName: staffName, email: staffEmail, phone: staffPhone, jobTitle: staffJobTitle, pin: staffPin })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not add this staff member.");
      setStaffName(""); setStaffEmail(""); setStaffPhone(""); setStaffJobTitle(""); setStaffPin("");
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
        body: JSON.stringify({
          name: profileName, legalName: profileLegalName, businessType: profileBusinessType, industry: profileIndustry,
          websiteUrl: websiteUrl || null, companyNumber: companyNumber || null,
          addressLine1, addressLine2, city, postcode,
          logoUrl: logoUrl || null, primaryColor, accentColor, supportEmail, supportPhone
        })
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
        body: JSON.stringify({ registrationStatus, registrationIdLast4: registrationLast4, taxBehavior, vatScheme })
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

  function downloadPaymentsCsv() {
    const rows = [
      ["Date", "Reference", "Staff member", "Customer email", "Subtotal GBP", "Tax GBP", "Total GBP", "Refunded GBP", "Status"],
      ...filteredPayments.map(payment => [
        new Date(payment.paidAt || payment.createdAt).toISOString(),
        payment.reference || "Service payment", payment.staffName, payment.customerEmail || "",
        (payment.subtotalPence / 100).toFixed(2), (payment.taxAmountPence / 100).toFixed(2),
        (payment.totalAmountPence / 100).toFixed(2), (payment.refundedPence / 100).toFixed(2), payment.status
      ])
    ];
    const csv = rows.map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(",")).join("\\r\\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "quickpay-business-payments.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  const provider = useMemo(() => overview?.providers.find(item => item.provider === "stripe") || null, [overview]);
  const filteredPayments = useMemo(() => {
    const query = paymentSearch.trim().toLowerCase();
    const now = new Date();
    return payments.filter(payment => {
      if (paymentStatusFilter !== "all" && payment.status !== paymentStatusFilter) return false;
      const haystack = `${payment.reference || ""} ${payment.staffName} ${payment.customerEmail || ""}`.toLowerCase();
      if (query && !haystack.includes(query)) return false;
      if (paymentRange !== "all") {
        const date = new Date(payment.paidAt || payment.createdAt);
        const cutoff = new Date(now);
        cutoff.setDate(cutoff.getDate() - (paymentRange === "7d" ? 7 : 30));
        if (Number.isNaN(date.getTime()) || date < cutoff) return false;
      }
      return true;
    });
  }, [payments, paymentSearch, paymentStatusFilter, paymentRange]);
  const activitySeries = useMemo(() => {
    const today = new Date();
    return Array.from({ length: 7 }, (_, index) => {
      const day = new Date(today);
      day.setHours(0, 0, 0, 0);
      day.setDate(day.getDate() - (6 - index));
      const key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
      const amount = payments.filter(payment => {
        if (payment.status !== "paid") return false;
        const date = new Date(payment.paidAt || payment.createdAt);
        const dateKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
        return dateKey === key;
      }).reduce((sum, payment) => sum + payment.totalAmountPence, 0);
      return { label: day.toLocaleDateString("en-GB", { weekday: "short" }), amount };
    });
  }, [payments]);
  const activityMax = Math.max(1, ...activitySeries.map(day => day.amount));
  const recentPayments = useMemo(() => [...payments]
    .sort((a, b) => new Date(b.paidAt || b.createdAt).getTime() - new Date(a.paidAt || a.createdAt).getTime())
    .slice(0, 5), [payments]);
  const primaryLocation = overview?.metrics.locations.find(location => location.is_default) || overview?.metrics.locations[0] || null;
  const setupChecks = [
    { label: "Business identity", done: Boolean(business?.legal_name && business?.business_type && business?.industry) },
    { label: "Customer contact", done: Boolean(supportEmail) },
    { label: "Business address", done: Boolean(primaryLocation?.address_line_1 && primaryLocation?.city && primaryLocation?.postcode) },
    { label: "Staff team", done: staff.length > 0 }
  ];
  const setupPercent = Math.round(setupChecks.filter(item => item.done).length / setupChecks.length * 100);
  const isManager = business?.role === "manager";
  const canManageTax = business?.role === "owner";

  if (loading) return <main className="qp-dashboard-loading"><div className="qp-spinner"/><span>Opening your business workspace…</span></main>;

  return (
    <main className="qp-dashboard-shell">
      <aside className="qp-sidebar">
        <QuickPayBrand className="qp-rocket-launch" />
        <div className="qp-sidebar-label">BUSINESS ACCOUNT</div>
        <div className="qp-side-business"><span className="qp-side-business-icon"><Building2 size={17}/></span><div><strong>{business?.name || "New business"}</strong><small>Business account</small></div></div>
        <nav className="qp-side-nav" aria-label="Business navigation">
          {tabs.map(item => <button key={item.id} className={tab===item.id?"active":""} onClick={()=>{setTab(item.id);setQrPreview(null);}}><item.icon size={17}/>{item.label}</button>)}
        </nav>
        <div className="qp-sidebar-bottom">
          <div className="qp-help-box"><CircleHelp size={17}/><strong>Need a hand?</strong><span>Keep your team, QR links and business records organised from one workspace.</span></div>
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
            <section className="qp-create-workspace qp-onboarding-workspace">
                <div className="qp-onboarding-heading">
                  <span className="qp-section-icon"><Building2 size={22}/></span>
                  <div><span className="qp-eyebrow"><span/> BUSINESS SETUP / 01</span><h1>Let’s set up your business properly.</h1><p>Build a complete business record now. These details help prepare your profile for a future payment-provider verification process.</p></div>
                </div>
                <div className="qp-onboarding-progress"><span style={{ width: "100%" }}/></div>
                <form className="qp-onboarding-form" onSubmit={createBusiness}>
                  <section className="qp-onboarding-section">
                    <div className="qp-onboarding-section-head"><span>01</span><div><h2>Business identity</h2><p>How customers know you, and how the business is legally organised.</p></div></div>
                    <div className="qp-fields-grid">
                      <label>Trading / public name <b>Required</b><input value={newBusinessName} onChange={e=>setNewBusinessName(e.target.value)} required minLength={2} maxLength={120} placeholder="e.g. Northside Coffee"/></label>
                      <label>Legal business name <b>Required</b><input value={newBusinessLegalName} onChange={e=>setNewBusinessLegalName(e.target.value)} required minLength={2} maxLength={160} placeholder="Name on official records"/></label>
                      <label>Business structure <b>Required</b><select value={newBusinessType} onChange={e=>setNewBusinessType(e.target.value)}><option value="sole_trader">Sole trader</option><option value="limited_company">Limited company</option><option value="partnership">Partnership</option><option value="llp">Limited liability partnership (LLP)</option><option value="charity">Charity / non-profit</option><option value="other">Other</option></select></label>
                      <label>Industry <b>Required</b><select value={newBusinessIndustry} onChange={e=>setNewBusinessIndustry(e.target.value)}><option>Retail</option><option>Hospitality</option><option>Food &amp; drink</option><option>Professional services</option><option>Beauty &amp; personal care</option><option>Trades &amp; home services</option><option>Online business</option><option>Other</option></select></label>
                      <label>Companies House number <span>Optional</span><input value={newBusinessCompanyNumber} onChange={e=>setNewBusinessCompanyNumber(e.target.value)} maxLength={32} placeholder="For registered companies"/></label>
                      <label>Business website <span>Optional</span><input type="url" value={newBusinessWebsite} onChange={e=>setNewBusinessWebsite(e.target.value)} placeholder="https://yourbusiness.co.uk"/></label>
                    </div>
                  </section>
                  <section className="qp-onboarding-section">
                    <div className="qp-onboarding-section-head"><span>02</span><div><h2>Customer contact</h2><p>Contact details customers can use if they need help with a payment.</p></div></div>
                    <div className="qp-fields-grid">
                      <label>Customer support email <b>Required</b><input type="email" value={newBusinessEmail} onChange={e=>setNewBusinessEmail(e.target.value)} required placeholder="support@yourbusiness.co.uk"/></label>
                      <label>Business phone <span>Optional</span><input type="tel" value={newBusinessPhone} onChange={e=>setNewBusinessPhone(e.target.value)} maxLength={40} placeholder="+44…"/></label>
                    </div>
                  </section>
                  <section className="qp-onboarding-section">
                    <div className="qp-onboarding-section-head"><span>03</span><div><h2>Main business address</h2><p>Stored in your private business profile. It is not automatically shown on customer-facing pages.</p></div></div>
                    <div className="qp-fields-grid">
                      <label className="qp-field-wide">Address line 1 <span>Optional for now</span><input value={newBusinessAddress1} onChange={e=>setNewBusinessAddress1(e.target.value)} maxLength={160} placeholder="Building number and street"/></label>
                      <label className="qp-field-wide">Address line 2 <span>Optional</span><input value={newBusinessAddress2} onChange={e=>setNewBusinessAddress2(e.target.value)} maxLength={160} placeholder="Suite, unit or area"/></label>
                      <label>Town / city <span>Optional</span><input value={newBusinessCity} onChange={e=>setNewBusinessCity(e.target.value)} maxLength={100} placeholder="Town or city"/></label>
                      <label>Postcode <span>Optional</span><input value={newBusinessPostcode} onChange={e=>setNewBusinessPostcode(e.target.value)} maxLength={24} placeholder="e.g. B1 1AA"/></label>
                      <label>Country <input value="United Kingdom" disabled readOnly/></label>
                      <label>Settlement currency <input value="GBP · Pound sterling" disabled readOnly/></label>
                    </div>
                  </section>
                  <div className="qp-onboarding-note"><ShieldCheck size={18}/><p><strong>Secure payment information stays with the provider.</strong> QuickPay will not ask you to type card details, bank account numbers or identity documents into this profile. Those checks must be completed directly in the payment provider’s secure onboarding when it is enabled.</p></div>
                  <button className="qp-primary-button qp-onboarding-submit" type="submit" disabled={busy}>{busy ? "Creating secure workspace…" : "Create business workspace"} <ArrowUpRight size={17}/></button>
                </form>
              </section>
          ) : (
            <>
              <div className="qp-page-heading">
                <div><span className="qp-eyebrow"><span/> BUSINESS WORKSPACE</span><h1>{tabs.find(item=>item.id===tab)?.label}</h1><p>{tab==="overview" ? "A clear view of your recorded sales, team and business setup." : tab==="team" ? "Manage staff access and the individual QR codes linked to each person." : tab==="payments" ? "Review payment activity, search transactions and export your records." : tab==="tax" ? "Keep your business tax details and price treatment in one place." : "Manage the details customers and your payment provider use to identify your business."}</p></div>
                <div className={"qp-status-chip "+(business.status==="active"?"ready":"setup")}><span/>{business.status==="active"?"Active workspace":"Setup in progress"}</div>
              </div>

              {tab==="overview" && <>
                <div className="qp-metric-grid">
                  <article className="qp-metric-card"><span className="qp-metric-icon green"><Wallet size={18}/></span><small>Gross processed</small><strong>{currency(paymentSummary.grossPence)}</strong><em>Across recorded transactions</em></article>
                  <article className="qp-metric-card"><span className="qp-metric-icon blue"><Receipt size={18}/></span><small>Transactions</small><strong>{paymentSummary.transactionCount.toLocaleString("en-GB")}</strong><em>Provider-confirmed records</em></article>
                  <article className="qp-metric-card"><span className="qp-metric-icon purple"><Users size={18}/></span><small>Active team</small><strong>{overview?.metrics.activeStaff ?? 0}</strong><em>People with workspace access</em></article>
                  <article className="qp-metric-card"><span className="qp-metric-icon amber"><QrCode size={18}/></span><small>Active QR codes</small><strong>{overview?.metrics.activeQrCodes ?? 0}</strong><em>Individual staff payment links</em></article>
                </div>
                <div className="qp-quick-actions" aria-label="Quick actions">
                  <button type="button" onClick={()=>setTab("team")}><Plus size={16}/> Add a staff member <ArrowUpRight size={14}/></button>
                  <button type="button" onClick={()=>setTab("payments")}><Receipt size={16}/> View transactions <ArrowUpRight size={14}/></button>
                  <button type="button" onClick={()=>setTab("settings")}><Building2 size={16}/> Edit business details <ArrowUpRight size={14}/></button>
                </div>
                <div className="qp-overview-grid">
                  <section className="qp-panel qp-performance-panel">
                    <div className="qp-panel-head"><div><span className="qp-eyebrow">PAYMENT PERFORMANCE</span><h2>Activity over the last 7 days</h2><p className="qp-panel-copy">Built from actual payment records. No sample figures are displayed.</p></div><span className="qp-badge pending">Recorded activity</span></div>
                    {payments.some(payment => payment.status === "paid") ? <div className="qp-activity-chart" aria-label="Paid transaction totals by day for the last seven days">
                      {activitySeries.map(day => <div className="qp-activity-column" key={day.label}><strong>{day.amount ? currency(day.amount) : "—"}</strong><div className="qp-activity-track"><i style={{ height: `${day.amount ? Math.max(5, day.amount / activityMax * 100) : 3}%` }}/></div><span>{day.label}</span></div>)}
                    </div> : <div className="qp-chart-empty"><span><CreditCard size={20}/></span><strong>Your payment activity will appear here.</strong><p>There are no paid business transactions recorded yet. The chart will populate once an approved provider is connected and live payments are enabled.</p></div>}
                  </section>
                  <section className="qp-panel qp-completion-panel">
                    <div className="qp-panel-head"><div><span className="qp-eyebrow">BUSINESS READINESS</span><h2>Your setup progress</h2><p className="qp-panel-copy">Keep your business information organised before payment onboarding.</p></div><strong className="qp-completion-number">{setupPercent}%</strong></div>
                    <div className="qp-completion-track"><span style={{ width: `${setupPercent}%` }}/></div>
                    <div className="qp-completion-list">{setupChecks.map(item=><div key={item.label} className={item.done ? "is-done" : ""}><span>{item.done ? <Check size={13}/> : <CircleHelp size={13}/>}</span><strong>{item.label}</strong><b>{item.done ? "Complete" : "To do"}</b></div>)}</div>
                    <button className="qp-text-button" onClick={()=>setTab("settings")}>Review business profile <ArrowUpRight size={15}/></button>
                  </section>
                </div>

                <section className="qp-panel qp-recent-panel">
                  <div className="qp-panel-head qp-recent-head"><div><span className="qp-eyebrow">LATEST ACTIVITY</span><h2>Recent transactions</h2><p className="qp-panel-copy">The latest payment records assigned to this business.</p></div><button className="qp-text-button" type="button" onClick={()=>setTab("payments")}>View all payments <ArrowUpRight size={15}/></button></div>
                  {recentPayments.length ? <div className="qp-table-wrap"><table className="qp-payments-table qp-recent-table"><thead><tr><th>Payment</th><th>Staff member</th><th>Amount</th><th>Status</th><th>Date</th></tr></thead><tbody>
                    {recentPayments.map(payment=><tr key={payment.id}>
                      <td><strong>{payment.reference || "Service payment"}</strong><small>{payment.customerEmail || "No receipt email"}</small></td>
                      <td>{payment.staffName}</td><td><strong>{currency(payment.totalAmountPence)}</strong></td>
                      <td><span className={"qp-payment-status "+(payment.status==="paid"?"paid":payment.status==="refunded"?"refunded":"pending")}>{payment.status.replace("_"," ")}</span></td>
                      <td>{new Date(payment.paidAt || payment.createdAt).toLocaleDateString("en-GB", { day:"numeric", month:"short", year:"numeric" })}</td>
                    </tr>)}
                  </tbody></table></div> : <div className="qp-empty-state qp-recent-empty"><Receipt size={24}/><strong>No transactions to show yet</strong><span>Once provider-confirmed payments are recorded, your latest activity will appear here.</span></div>}
                </section>

                <div className="qp-content-grid">
                  <section className="qp-panel qp-provider-panel">
                    <div className="qp-panel-head"><div><span className="qp-eyebrow">PAYMENT SETUP</span><h2>Connect your payment account</h2></div><span className={"qp-badge "+(provider?.connection_status==="active" && provider.charges_enabled ? "ready" : "pending")}>{provider?.connection_status==="active" && provider.charges_enabled ? "Connected" : provider?.connection_status==="pending" ? "Setup pending" : "Not connected"}</span></div>
                    <div className="qp-provider-brand"><span><CreditCard size={23}/></span><div><strong>Business payment provider</strong><small>Your business must receive payments through its own provider account.</small></div></div>
                    <div className="qp-provider-status-list">
                      <div><span>Account verification</span><b>{provider?.details_submitted ? "Submitted" : "Not started"}</b></div>
                      <div><span>Card payments</span><b>{provider?.charges_enabled ? "Enabled" : "Not enabled"}</b></div>
                      <div><span>Payouts</span><b>{provider?.payouts_enabled ? "Enabled" : "Not enabled"}</b></div>
                    </div>
                    <div className="qp-provider-note"><ShieldCheck size={17}/><p>QuickPay does not hold business funds. Bank details, identity checks and payout information must be entered directly with the payment provider in its secure onboarding flow. Provider onboarding is not enabled in this build.</p></div>
                    <button className="qp-secondary-button" disabled>Payment provider connection unavailable</button>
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
                {!isManager && <form className="qp-inline-form qp-staff-create-form" onSubmit={inviteStaff}>
                  <label>Full name <b>Required</b><input value={staffName} onChange={e=>setStaffName(e.target.value)} required minLength={2} maxLength={100} placeholder="First and last name"/></label>
                  <label>Job title / team <span>Optional</span><input value={staffJobTitle} onChange={e=>setStaffJobTitle(e.target.value)} maxLength={80} placeholder="e.g. Store assistant"/></label>
                  <label>Work email <span>Optional</span><input type="email" value={staffEmail} onChange={e=>setStaffEmail(e.target.value)} maxLength={254} placeholder="name@business.co.uk"/></label>
                  <label>Contact phone <span>Optional</span><input type="tel" value={staffPhone} onChange={e=>setStaffPhone(e.target.value)} maxLength={40} placeholder="+44…"/></label>
                  <label>Temporary staff PIN <b>Required · 6–10 digits</b><input value={staffPin} onChange={e=>setStaffPin(e.target.value)} required inputMode="numeric" minLength={6} maxLength={10} pattern="[0-9]{6,10}" placeholder="Enter a unique PIN"/></label>
                  <div className="qp-staff-form-foot"><ShieldCheck size={15}/> PINs are stored as a protected hash and are not shown again after creation.</div>
                  <button className="qp-primary-button" type="submit" disabled={busy}><Plus size={17}/> Add staff member</button>
                </form>}
                {staff.length===0 ? <div className="qp-empty-state"><Users size={25}/><strong>No staff added yet</strong><span>Add your first employee to create their individual QR code.</span></div> :
                  <div className="qp-staff-grid">{staff.map(person=><article className="qp-staff-card" key={person.id}>
                    <div className="qp-staff-top"><span className="qp-avatar">{person.display_name.slice(0,1).toUpperCase()}</span><span className={"qp-badge "+(person.active?"ready":"paused")}>{person.active?"Active":"Paused"}</span></div>
                    <h3>{person.display_name}</h3><p>{person.job_title || "Staff member"} · Added {new Date(person.created_at).toLocaleDateString("en-GB")}</p>
                    <div className="qp-staff-contact">{person.email && <span>{person.email}</span>}{person.phone && <span>{person.phone}</span>}</div>
                    {person.qr?.active ? <button className="qp-secondary-button" onClick={()=>setQrPreview(person)}><QrCode size={16}/> View individual QR</button> : <span className="qp-muted-label">QR unavailable</span>}
                    {!isManager && <button className="qp-staff-toggle" disabled={busy} onClick={()=>void toggleStaff(person)}>{person.active?"Pause access":"Reactivate access"}</button>}
                  </article>)}</div>}
              </section>}

              {tab==="payments" && <section className="qp-panel">
                <div className="qp-panel-head qp-payments-heading"><div><span className="qp-eyebrow">PAYMENT ACTIVITY</span><h2>Business transactions</h2><p className="qp-panel-copy">Only transactions assigned to this business are shown. Provider confirmations are required before a payment is recorded.</p></div><div className="qp-payments-actions"><span className="qp-badge pending">Read-only ledger</span><button className="qp-secondary-button" type="button" onClick={downloadPaymentsCsv} disabled={!payments.length}><ArrowDownToLine size={15}/> Export CSV</button></div></div>
                <div className="qp-payment-summary">
                  <article><small>Recorded transactions</small><strong>{paymentSummary.transactionCount}</strong></article>
                  <article><small>Gross processed</small><strong>{currency(paymentSummary.grossPence)}</strong></article>
                  <article><small>Refunded</small><strong>{currency(paymentSummary.refundedPence)}</strong></article>
                  <article><small>Tax recorded</small><strong>{currency(paymentSummary.taxRecordedPence)}</strong></article>
                </div>
                {payments.length===0 ? <div className="qp-empty-state"><Receipt size={25}/><strong>No payments recorded yet</strong><span>Payments will appear here after the business payment provider is connected and verified.</span></div> : <>
                  <div className="qp-payment-filters">
                    <input value={paymentSearch} onChange={e=>setPaymentSearch(e.target.value)} placeholder="Search reference, staff or email…" aria-label="Search payments"/>
                    <select value={paymentStatusFilter} onChange={e=>setPaymentStatusFilter(e.target.value)} aria-label="Filter payment status"><option value="all">All statuses</option><option value="paid">Paid</option><option value="refunded">Refunded</option><option value="payment_failed">Failed</option></select>
                    <select value={paymentRange} onChange={e=>setPaymentRange(e.target.value)} aria-label="Filter payment date"><option value="all">All dates</option><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option></select>
                  </div>
                  <div className="qp-table-wrap"><table className="qp-payments-table"><thead><tr><th>Payment</th><th>Staff member</th><th>Subtotal</th><th>Tax</th><th>Total</th><th>Status</th><th>Date</th></tr></thead><tbody>
                    {filteredPayments.map(payment=><tr key={payment.id}>
                      <td><strong>{payment.reference || "Service payment"}</strong><small>{payment.customerEmail || "No receipt email"}</small></td>
                      <td>{payment.staffName}</td><td>{currency(payment.subtotalPence)}</td><td>{currency(payment.taxAmountPence)}</td><td><strong>{currency(payment.totalAmountPence)}</strong></td>
                      <td><span className={"qp-payment-status "+(payment.status==="paid"?"paid":payment.status==="refunded"?"refunded":"pending")}>{payment.status.replace("_"," ")}</span></td>
                      <td>{new Date(payment.paidAt || payment.createdAt).toLocaleDateString("en-GB")}</td>
                    </tr>)}
                  </tbody></table></div>
                  {filteredPayments.length===0 && <div className="qp-filter-empty">No transactions match these filters.</div>}
                </>}
              </section>}

              {tab==="tax" && <section className="qp-panel qp-form-panel">
                <div className="qp-panel-head"><div><span className="qp-eyebrow">TAX CONFIGURATION</span><h2>Tax registration</h2><p className="qp-panel-copy">Save your business's tax position. QuickPay will not assume every business must charge VAT.</p></div><span className={"qp-badge "+(overview?.tax.automatic_tax_enabled?"ready":"pending")}>{overview?.tax.automatic_tax_enabled?"Automatic tax active":"Automatic tax inactive"}</span></div>
                <form className="qp-settings-form" onSubmit={saveTax}>
                  <label>Business tax registration<select value={registrationStatus} onChange={e=>setRegistrationStatus(e.target.value as TaxSettings["registration_status"])}><option value="not_registered">Not registered</option><option value="pending">Registration pending</option><option value="registered">Registered</option></select></label>
                  <label>VAT registration reference — final four characters<input value={registrationLast4} onChange={e=>setRegistrationLast4(e.target.value)} maxLength={4} placeholder="Optional; do not enter the full number"/></label>
                  <label>VAT scheme<select value={vatScheme} onChange={e=>setVatScheme(e.target.value)}><option value="">Not selected</option><option value="standard">Standard accounting</option><option value="flat_rate">Flat Rate Scheme</option><option value="cash_accounting">Cash Accounting Scheme</option><option value="annual_accounting">Annual Accounting Scheme</option></select></label>
                  <label>How are your prices displayed?<select value={taxBehavior} onChange={e=>setTaxBehavior(e.target.value as TaxSettings["tax_behavior"])}><option value="exclusive">VAT added to displayed price</option><option value="inclusive">Displayed price includes VAT</option></select></label>
                  <div className="qp-tax-explainer"><ShieldCheck size={19}/><div><strong>These are records, not a tax calculation.</strong><p>Only the final four characters of a registration reference are stored here. QuickPay does not determine whether you must register, calculate VAT or submit returns. Automatic tax is inactive until a verified payment provider and tax setup are connected.</p></div></div>
                  <button className="qp-primary-button" type="submit" disabled={busy || !canManageTax}>Save tax settings <ArrowUpRight size={17}/></button>
                </form>
              </section>}

              {tab==="settings" && <section className="qp-panel qp-form-panel">
                <div className="qp-panel-head"><div><span className="qp-eyebrow">BUSINESS IDENTITY</span><h2>Customise your profile</h2><p className="qp-panel-copy">These details will be used on your business workspace and future customer payment pages.</p></div><span className="qp-section-icon"><Palette size={19}/></span></div>
                <form className="qp-settings-form qp-profile-form" onSubmit={saveProfile}>
                  <div className="qp-profile-section"><span className="qp-eyebrow">PUBLIC &amp; LEGAL IDENTITY</span><div className="qp-fields-grid">
                    <label>Trading / public name<input value={profileName} onChange={e=>setProfileName(e.target.value)} required maxLength={120}/></label>
                    <label>Legal business name<input value={profileLegalName} onChange={e=>setProfileLegalName(e.target.value)} required maxLength={160}/></label>
                    <label>Business structure<select value={profileBusinessType} onChange={e=>setProfileBusinessType(e.target.value)}><option value="sole_trader">Sole trader</option><option value="limited_company">Limited company</option><option value="partnership">Partnership</option><option value="llp">Limited liability partnership (LLP)</option><option value="charity">Charity / non-profit</option><option value="other">Other</option></select></label>
                    <label>Industry<input value={profileIndustry} onChange={e=>setProfileIndustry(e.target.value)} maxLength={80}/></label>
                    <label>Companies House number<input value={companyNumber} onChange={e=>setCompanyNumber(e.target.value)} maxLength={32} placeholder="Optional"/></label>
                    <label>Business website<input type="url" value={websiteUrl} onChange={e=>setWebsiteUrl(e.target.value)} placeholder="https://…"/></label>
                  </div></div>
                  <div className="qp-profile-section"><span className="qp-eyebrow">CUSTOMER CONTACT</span><div className="qp-fields-grid">
                    <label>Support email<input type="email" value={supportEmail} onChange={e=>setSupportEmail(e.target.value)} placeholder="support@yourbusiness.co.uk"/></label>
                    <label>Support phone<input type="tel" value={supportPhone} onChange={e=>setSupportPhone(e.target.value)} maxLength={40} placeholder="Optional contact number"/></label>
                  </div></div>
                  <div className="qp-profile-section"><span className="qp-eyebrow">REGISTERED / MAIN ADDRESS</span><p className="qp-form-hint">Stored in your private business profile. It is not automatically shown on customer-facing pages.</p><div className="qp-fields-grid">
                    <label className="qp-field-wide">Address line 1<input value={addressLine1} onChange={e=>setAddressLine1(e.target.value)} maxLength={160}/></label>
                    <label className="qp-field-wide">Address line 2<input value={addressLine2} onChange={e=>setAddressLine2(e.target.value)} maxLength={160}/></label>
                    <label>Town / city<input value={city} onChange={e=>setCity(e.target.value)} maxLength={100}/></label>
                    <label>Postcode<input value={postcode} onChange={e=>setPostcode(e.target.value)} maxLength={24}/></label>
                  </div></div>
                  <div className="qp-profile-section"><span className="qp-eyebrow">CUSTOMER-FACING BRAND</span><label>Business logo image URL<input type="url" value={logoUrl} onChange={e=>setLogoUrl(e.target.value)} placeholder="Optional HTTPS image address"/></label>
                    <div className="qp-color-fields"><label>Primary brand colour<input type="color" value={primaryColor} onChange={e=>setPrimaryColor(e.target.value)}/></label><label>Accent brand colour<input type="color" value={accentColor} onChange={e=>setAccentColor(e.target.value)}/></label></div>
                  </div>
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
