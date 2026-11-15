"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowDownToLine, ArrowUpRight, Banknote, BarChart3, Building2, Check, ChevronDown, CircleHelp,
  CreditCard, FileText, LayoutDashboard, Link2, LogOut, MapPin, Package, Palette, Plus, QrCode, Receipt, Settings2,
  ShieldCheck, Store, Trash2, Users, Wallet, X, Menu, KeyRound, Pencil, Printer, Search
} from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import QuickPayBrand from "@/components/QuickPayBrand";
import "../business.css";
import "./dashboard.css";
import "./ux.css";
import "./premium.css";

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
  id: string; username?: string; display_name: string; email?: string | null; phone?: string | null; job_title?: string | null; active: boolean; created_at: string;
  qr: { public_token: string; active: boolean } | null; business_location_id?: string | null; location_name?: string | null;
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
type ProductRow = { id: string; name: string; description: string | null; category: string | null; sku: string | null; price_pence: number; active: boolean; track_inventory: boolean; stock_quantity: number | null };
type PaymentLinkRow = { id: string; title: string; description: string | null; amount_mode: "fixed" | "customer_choice"; amount_pence: number | null; public_token: string; active: boolean; allow_tips: boolean; expires_at: string | null; created_at: string };
type InvoiceRow = { id: string; invoice_number: string; customer_name: string; customer_email: string | null; subtotal_pence: number; tax_amount_pence: number; total_amount_pence: number; status: string; due_date: string | null; created_at: string };
type CustomerRow = { customer_email: string; transaction_count: number; gross_pence: number; refunded_pence: number; last_paid_at: string | null };
type LocationRow = { id: string; name: string; address_line_1: string | null; city: string | null; postcode: string | null; is_default: boolean; active: boolean };

type TabId = "overview" | "payments" | "payouts" | "links" | "invoices" | "customers" | "products" | "team" | "qr" | "locations" | "reports" | "tax" | "settings";
type NavItem = { id: TabId; label: string; icon: LucideIcon };
type NavGroup = { label: string; items: NavItem[] };

const navGroups: NavGroup[] = [
  { label: "Workspace", items: [{ id: "overview", label: "Overview", icon: LayoutDashboard }] },
  { label: "Money", items: [
    { id: "payments", label: "Payments", icon: Receipt },
    { id: "payouts", label: "Payouts", icon: Banknote },
    { id: "links", label: "Payment links", icon: Link2 },
    { id: "invoices", label: "Invoices", icon: FileText }
  ] },
  { label: "Customers & sales", items: [
    { id: "customers", label: "Customers", icon: Users },
    { id: "products", label: "Products", icon: Package }
  ] },
  { label: "People & places", items: [
    { id: "team", label: "Team", icon: Users },
    { id: "qr", label: "QR centre", icon: QrCode },
    { id: "locations", label: "Locations", icon: MapPin }
  ] },
  { label: "Insights & settings", items: [
    { id: "reports", label: "Reports", icon: BarChart3 },
    { id: "tax", label: "Tax settings", icon: Wallet },
    { id: "settings", label: "Business profile", icon: Settings2 }
  ] }
];
const tabs: NavItem[] = navGroups.flatMap(group => group.items);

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
  const [paymentSummary, setPaymentSummary] = useState({ transactionCount: 0, paidCount: 0, grossPence: 0, refundedPence: 0, taxRecordedPence: 0, netPence: 0 });
  const [paymentPage, setPaymentPage] = useState(1);
  const [paymentTotal, setPaymentTotal] = useState(0);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [paymentLinks, setPaymentLinks] = useState<PaymentLinkRow[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [locations, setLocations] = useState<LocationRow[]>([]);
  const [activity, setActivity] = useState<{id:string;action:string;target_type:string;created_at:string}[]>([]);
  const [productForm, setProductForm] = useState({ name: "", price: "", category: "", sku: "", stock: "" });
  const [linkForm, setLinkForm] = useState({ title: "", description: "", amountMode: "fixed", amount: "", minimum: "", maximum: "", expiresAt: "", allowTips: false });
  const [invoiceForm, setInvoiceForm] = useState({ customerName: "", customerEmail: "", subtotal: "", tax: "0", total: "", dueDate: "" });
  const [locationForm, setLocationForm] = useState({ name: "", addressLine1: "", city: "", postcode: "", phone: "", email: "" });
  const [tab, setTab] = useState<TabId>("overview");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  useEffect(() => {
    if (!mobileNavOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileNavOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [mobileNavOpen]);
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
  const [createdStaffAccess, setCreatedStaffAccess] = useState<{displayName:string;username:string;pin:string}|null>(null);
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
  const [staffLocationId, setStaffLocationId] = useState("");
  const [staffSearch, setStaffSearch] = useState("");
  const [staffEditor, setStaffEditor] = useState<StaffMember | null>(null);
  const [staffEditForm, setStaffEditForm] = useState({ displayName: "", email: "", phone: "", jobTitle: "", locationId: "" });
  const [resetPasscode, setResetPasscode] = useState<{ displayName: string; username: string; pin: string } | null>(null);
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState("");
  const commandInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen(true);
      }
      if (event.key === "Escape") {
        setCommandOpen(false);
        setStaffEditor(null);
        setResetPasscode(null);
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  useEffect(() => {
    if (!commandOpen) return;
    setCommandQuery("");
    const frame = window.requestAnimationFrame(() => commandInputRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [commandOpen]);

  const requestHeaders = useCallback((token: string, businessId?: string) => ({
    Authorization: "Bearer " + token,
    ...(businessId ? { "x-business-id": businessId } : {})
  }), []);

  const loadBusiness = useCallback(async (token: string, businessId: string) => {
    const headers = requestHeaders(token, businessId);
    const [overviewResponse, teamResponse, paymentsResponse, operationsResponse] = await Promise.all([
      fetch("/api/businesses/current", { headers }),
      fetch("/api/businesses/team", { headers }),
      fetch("/api/businesses/payments?page=1&pageSize=100", { headers }),
      fetch("/api/businesses/operations", { headers })
    ]);
    const [overviewData, teamData, paymentsData, operationsData] = await Promise.all([overviewResponse.json(), teamResponse.json(), paymentsResponse.json(), operationsResponse.json()]);
    if (!overviewResponse.ok) throw new Error(overviewData.error || "Unable to load this business.");
    if (!teamResponse.ok) throw new Error(teamData.error || "Unable to load the staff team.");
    if (!paymentsResponse.ok) throw new Error(paymentsData.error || "Unable to load business payments.");
    if (!operationsResponse.ok) throw new Error(operationsData.error || "Unable to load business tools.");
    setOverview(overviewData);
    setBusiness({ ...overviewData.business, role: overviewData.role });
    setStaff(teamData.staff || []);
    setPayments(paymentsData.payments || []);
    setPaymentSummary(paymentsData.summary || { transactionCount: 0, paidCount: 0, grossPence: 0, refundedPence: 0, taxRecordedPence: 0, netPence: 0 });
    setPaymentPage(paymentsData.pagination?.page || 1); setPaymentTotal(paymentsData.pagination?.total || 0);
    setProducts(operationsData.products || []); setPaymentLinks(operationsData.paymentLinks || []);
    setInvoices(operationsData.invoices || []); setCustomers(operationsData.customers || []);
    setLocations(operationsData.locations || []); setActivity(operationsData.activity || []);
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
        body: JSON.stringify({ displayName: staffName, email: staffEmail, phone: staffPhone, jobTitle: staffJobTitle, pin: staffPin, locationId: staffLocationId || null })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not add this staff member.");
      setStaffName(""); setStaffEmail(""); setStaffPhone(""); setStaffJobTitle(""); setStaffPin(""); setStaffLocationId("");
      setCreatedStaffAccess({displayName:data.staff.display_name,username:data.staff.username,pin:staffPin});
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

  function openStaffEditor(person: StaffMember) {
    setStaffEditor(person);
    setStaffEditForm({
      displayName: person.display_name || "",
      email: person.email || "",
      phone: person.phone || "",
      jobTitle: person.job_title || "",
      locationId: person.business_location_id || ""
    });
  }

  async function saveStaffEditor(event: FormEvent) {
    event.preventDefault();
    if (!session || !business || !staffEditor) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/businesses/team", {
        method: "PATCH",
        headers: { ...requestHeaders(session.access_token, business.id), "Content-Type": "application/json" },
        body: JSON.stringify({
          staffId: staffEditor.id,
          displayName: staffEditForm.displayName,
          email: staffEditForm.email,
          phone: staffEditForm.phone,
          jobTitle: staffEditForm.jobTitle,
          locationId: staffEditForm.locationId || null
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save staff details.");
      await loadBusiness(session.access_token, business.id);
      setStaffEditor(null);
      setNotice("Staff profile updated.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save staff details.");
    } finally { setBusy(false); }
  }

  async function resetStaffPasscode(person: StaffMember) {
    if (!session || !business) return;
    if (!window.confirm(`Create a new temporary passcode for ${person.display_name}? Their current passcode will stop working immediately.`)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/businesses/team", {
        method: "PATCH",
        headers: { ...requestHeaders(session.access_token, business.id), "Content-Type": "application/json" },
        body: JSON.stringify({ staffId: person.id, resetPin: true })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not reset this passcode.");
      setResetPasscode({ displayName: data.displayName, username: data.username, pin: data.temporaryPin });
      setNotice("A new temporary passcode has been created. Copy it now; it will not be shown again.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not reset this passcode.");
    } finally { setBusy(false); }
  }

  async function downloadQrPng() {
    const svg = document.querySelector(".qp-qr-canvas svg") as SVGSVGElement | null;
    if (!svg || !qrPreview) return;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    const svgUrl = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml;charset=utf-8" }));
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 1200; canvas.height = 1200;
      const context = canvas.getContext("2d");
      if (!context) { URL.revokeObjectURL(svgUrl); setError("PNG export is not supported in this browser."); return; }
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(blob => {
        URL.revokeObjectURL(svgUrl);
        if (!blob) { setError("Could not create the QR image."); return; }
        const pngUrl = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = pngUrl;
        anchor.download = "quickpay-" + qrPreview.display_name.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-qr.png";
        anchor.click();
        window.setTimeout(() => URL.revokeObjectURL(pngUrl), 1000);
        setNotice("QR code exported as a high-resolution PNG.");
      }, "image/png");
    };
    image.onerror = () => { URL.revokeObjectURL(svgUrl); setError("Could not render the QR image."); };
    image.src = svgUrl;
  }

  function printQr() {
    const svg = document.querySelector(".qp-qr-canvas svg") as SVGSVGElement | null;
    if (!svg || !qrPreview) return;
    const popup = window.open("", "_blank", "width=720,height=820");
    if (!popup) { setError("Allow pop-ups to print this QR code."); return; }
    const safeName = qrPreview.display_name.replace(/[&<>"]/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[character] || character));
    const svgMarkup = new XMLSerializer().serializeToString(svg);
    popup.document.write(`<!doctype html><html><head><title>QuickPay QR — ${safeName}</title><style>body{font-family:Arial,sans-serif;margin:0;padding:48px;text-align:center;color:#142b31}h1{font-size:28px;margin:0 0 8px}p{color:#60716d;margin:0 0 28px}svg{width:340px;height:340px;max-width:80vw}small{display:block;margin-top:26px;color:#7d8a84;letter-spacing:1.5px;font-size:10px}</style></head><body><h1>${safeName}</h1><p>Scan to open this staff member's QuickPay profile</p>${svgMarkup}<small>QUICKPAY · STAFF PAYMENT PROFILE</small><script>window.onload=()=>window.print()</script></body></html>`);
    popup.document.close();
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

  async function runOperation(method: "POST" | "PATCH" | "DELETE", body: Record<string, unknown>, type?: string, id?: string) {
    if (!session || !business) throw new Error("Your business session has expired.");
    const url=method==="DELETE"?"/api/businesses/operations?type="+type+"&id="+encodeURIComponent(id||""):"/api/businesses/operations";
    const response=await fetch(url,{method,headers:{...requestHeaders(session.access_token,business.id),...(method!=="DELETE"?{"Content-Type":"application/json"}:{})},...(method!=="DELETE"?{body:JSON.stringify(body)}:{})});
    const data=await response.json();if(!response.ok)throw new Error(data.error||"The operation could not be completed.");
    await loadBusiness(session.access_token,business.id);return data;
  }
  async function submitOperation(event:FormEvent,type:"product"|"payment_link"|"invoice"|"location"){
    event.preventDefault();if(!session||!business||isManager)return;setBusy(true);setError("");setNotice("");
    const pence=(v:string)=>Math.round(Number(v)*100);let body:Record<string,unknown>={type};
    if(type==="product")body={type,name:productForm.name,category:productForm.category,sku:productForm.sku,pricePence:pence(productForm.price),trackInventory:productForm.stock!=="",stockQuantity:productForm.stock===""?null:Number(productForm.stock)};
    if(type==="payment_link")body={type,title:linkForm.title,description:linkForm.description,amountMode:linkForm.amountMode,amountPence:linkForm.amountMode==="fixed"?pence(linkForm.amount):null,minimumAmountPence:linkForm.minimum===""?null:pence(linkForm.minimum),maximumAmountPence:linkForm.maximum===""?null:pence(linkForm.maximum),expiresAt:linkForm.expiresAt?new Date(linkForm.expiresAt+"T23:59:59").toISOString():null,allowTips:linkForm.allowTips};
    if(type==="invoice")body={type,customerName:invoiceForm.customerName,customerEmail:invoiceForm.customerEmail,subtotalPence:pence(invoiceForm.subtotal),taxPence:pence(invoiceForm.tax||"0"),totalPence:pence(invoiceForm.total),dueDate:invoiceForm.dueDate||null};
    if(type==="location")body={type,...locationForm};
    try{await runOperation("POST",body);if(type==="product")setProductForm({name:"",price:"",category:"",sku:"",stock:""});if(type==="payment_link")setLinkForm({title:"",description:"",amountMode:"fixed",amount:"",minimum:"",maximum:"",expiresAt:"",allowTips:false});if(type==="invoice")setInvoiceForm({customerName:"",customerEmail:"",subtotal:"",tax:"0",total:"",dueDate:""});if(type==="location")setLocationForm({name:"",addressLine1:"",city:"",postcode:"",phone:"",email:""});setNotice(type==="invoice"?"Draft invoice saved. Sending is not active yet.":"Saved successfully.");}
    catch(e){setError(e instanceof Error?e.message:"Could not save this item.");}finally{setBusy(false);}
  }
  async function toggleOperation(type:"product"|"payment_link"|"location",id:string,active:boolean){setBusy(true);setError("");try{await runOperation("PATCH",{type,id,active});setNotice(active?"Item activated.":"Item paused.");}catch(e){setError(e instanceof Error?e.message:"Could not update item.");}finally{setBusy(false);}}
  async function setDefaultLocation(id:string){setBusy(true);setError("");try{await runOperation("PATCH",{type:"location",id,makeDefault:true});setNotice("Default location updated.");}catch(e){setError(e instanceof Error?e.message:"Could not change default location.");}finally{setBusy(false);}}
  async function deleteOperation(type:"product"|"payment_link"|"invoice",id:string){if(!window.confirm("Remove this item? This cannot be undone."))return;setBusy(true);setError("");try{await runOperation("DELETE",{},type,id);setNotice("Item removed.");}catch(e){setError(e instanceof Error?e.message:"Could not remove item.");}finally{setBusy(false);}}
  async function changePaymentPage(nextPage:number){if(!session||!business||nextPage<1)return;setBusy(true);try{const response=await fetch("/api/businesses/payments?page="+nextPage+"&pageSize=100",{headers:requestHeaders(session.access_token,business.id)});const data=await response.json();if(!response.ok)throw new Error(data.error||"Unable to load payments.");setPayments(data.payments||[]);setPaymentPage(data.pagination?.page||nextPage);}catch(e){setError(e instanceof Error?e.message:"Unable to change payment page.");}finally{setBusy(false);}}
  async function signOut() {
    await getSupabaseBrowserClient().auth.signOut();
    router.replace("/business");
  }

  async function downloadPaymentsCsv() {
    if (!session || !business) return;
    setBusy(true); setError("");
    try {
      const params = new URLSearchParams({ status: paymentStatusFilter, range: paymentRange, search: paymentSearch.trim() });
      const response = await fetch("/api/businesses/payments/export?" + params.toString(), {
        headers: requestHeaders(session.access_token, business.id)
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Unable to export payment records.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "quickpay-business-payments.csv";
      anchor.click();
      URL.revokeObjectURL(url);
      setNotice("Filtered payment records exported.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to export payment records.");
    } finally { setBusy(false); }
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
  const filteredStaff = useMemo(() => {
    const query = staffSearch.trim().toLowerCase();
    if (!query) return staff;
    return staff.filter(person => `${person.display_name} ${person.username || ""} ${person.email || ""} ${person.job_title || ""} ${person.location_name || ""}`.toLowerCase().includes(query));
  }, [staff, staffSearch]);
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
      {mobileNavOpen && <button type="button" className="qp-sidebar-scrim" aria-label="Close navigation" onClick={()=>setMobileNavOpen(false)}/>}
      <aside className={`qp-sidebar ${mobileNavOpen ? "is-open" : ""}`}>
        <div className="qp-sidebar-brand-row">
          <QuickPayBrand className="qp-rocket-launch" />
          <span className="qp-sidebar-edition">BUSINESS</span>
          <button type="button" className="qp-sidebar-close" aria-label="Close navigation" onClick={()=>setMobileNavOpen(false)}><X size={17}/></button>
        </div>
        <div className="qp-side-business"><span className="qp-side-business-icon"><Building2 size={17}/></span><div><strong>{business?.name || "New business"}</strong><small>{business?.role ? business.role + " workspace" : "Business workspace"}</small></div><span className={"qp-business-status-dot " + (business?.status === "active" ? "is-active" : "is-setup")} title={business?.status === "active" ? "Business active" : "Setup in progress"}/></div>
        <nav className="qp-side-nav" aria-label="Business navigation">
          {navGroups.map(group => <div className="qp-nav-group" key={group.label}>
            <span className="qp-nav-group-label">{group.label}</span>
            {group.items.map(item => <button type="button" key={item.id} className={tab===item.id?"active":""} aria-current={tab===item.id?"page":undefined} onClick={()=>{setTab(item.id);setQrPreview(null);setMobileNavOpen(false);}}><item.icon size={17}/><span>{item.label}</span>{tab===item.id&&<i className="qp-nav-active-mark"/>}</button>)}
          </div>)}
        </nav>
        <div className="qp-sidebar-bottom">
          <button type="button" className="qp-help-box" onClick={()=>{setTab("settings");setMobileNavOpen(false);}}><span className="qp-help-icon"><Settings2 size={17}/></span><div><strong>Business settings</strong><span>Update your identity and contact details.</span></div><ArrowUpRight size={14}/></button>
          <button className="qp-signout" onClick={signOut}><LogOut size={16}/> Sign out</button>
          <div className="qp-sidebar-footnote">QUICKPAY / BUSINESS WORKSPACE</div>
        </div>
      </aside>

      <section className="qp-dashboard-main">
        <header className="qp-dashboard-topbar">
          <div className="qp-topbar-leading">
            <button type="button" className="qp-mobile-menu" aria-label="Open navigation" aria-expanded={mobileNavOpen} onClick={()=>setMobileNavOpen(true)}><Menu size={19}/></button>
            <div className="qp-topbar-title"><span>QUICKPAY / WORKSPACE</span><strong>{tabs.find(item=>item.id===tab)?.label || "Overview"}</strong></div>
          </div>
          <div className="qp-topbar-right">
            <button type="button" className="qp-command-trigger" onClick={() => setCommandOpen(true)} aria-label="Open quick navigation">
              <Search size={16}/><span>Jump to a section</span><kbd>Ctrl K</kbd>
            </button>
            {businesses.length>1 && <label className="qp-business-select"><span>Workspace</span><select value={business?.id || ""} onChange={e=>void changeBusiness(e.target.value)}>{businesses.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select><ChevronDown size={14}/></label>}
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
                <div><span className="qp-eyebrow"><span/> BUSINESS WORKSPACE</span><h1>{tabs.find(item=>item.id===tab)?.label}</h1><p>{tab==="overview" ? "A live view of recorded sales, team activity and business readiness." : tab==="payments" ? "Search, review and export provider-confirmed payment records." : tab==="payouts" ? "Understand settlements and payout status from your provider." : tab==="reports" ? "Explore business performance using transaction data." : tab==="customers" ? "Review customers with recorded payment history." : tab==="team" ? "Manage employees and staff access." : tab==="qr" ? "Manage individual staff QR destinations." : tab==="links" ? "Create and manage reusable payment links." : tab==="products" ? "Build a catalogue of products and services." : tab==="invoices" ? "Create and manage draft invoices." : tab==="locations" ? "Manage branches and default locations." : tab==="tax" ? "Keep tax registration and price treatment records." : "Manage business identity and customer-facing details."}</p></div>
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

              {tab==="payouts" && <section className="qp-panel qp-ops-panel"><div className="qp-panel-head"><div><span className="qp-eyebrow">SETTLEMENTS</span><h2>Business payouts</h2><p className="qp-panel-copy">Payout information appears after your payment-provider account is connected.</p></div><span className="qp-badge pending">{provider?.payouts_enabled?"Payouts enabled":"Not connected"}</span></div><div className="qp-ops-highlight"><span className="qp-ops-icon"><Banknote size={23}/></span><div><small>AVAILABLE PAYOUT BALANCE</small><strong>Not available yet</strong><p>QuickPay does not estimate a balance or hold merchant funds. A verified provider balance is not connected.</p></div></div><div className="qp-ops-three"><article><small>Next payout</small><strong>Not available</strong><span>Provider connection required</span></article><article><small>Last payout</small><strong>Not available</strong><span>No settlement records</span></article><article><small>Payout schedule</small><strong>Not configured</strong><span>Managed by provider</span></article></div></section>}
              {tab==="reports" && <section className="qp-panel qp-ops-panel"><div className="qp-panel-head"><div><span className="qp-eyebrow">BUSINESS INTELLIGENCE</span><h2>Performance reports</h2><p className="qp-panel-copy">Financial totals use the complete ledger, not just the current 100-row page.</p></div><span className="qp-badge ready">Live database totals</span></div><div className="qp-ops-three"><article><small>Gross processed</small><strong>{currency(paymentSummary.grossPence)}</strong><span>Confirmed transactions</span></article><article><small>Net after refunds</small><strong>{currency(paymentSummary.netPence)}</strong><span>Gross less recorded refunds</span></article><article><small>Total transactions</small><strong>{paymentSummary.transactionCount.toLocaleString("en-GB")}</strong><span>{paymentSummary.paidCount.toLocaleString("en-GB")} paid or refunded</span></article></div><div className="qp-ops-report-note">Custom date ranges, payment-method fees, staff comparisons, location comparisons and tax/settlement exports remain to be built.</div><div className="qp-panel-head qp-ops-subhead"><div><span className="qp-eyebrow">BUSINESS ACTIVITY</span><h2>Recent changes</h2></div></div>{activity.length?<div className="qp-ops-list">{activity.slice(0,8).map(a=><article className="qp-ops-list-row" key={a.id}><div><strong>{a.action.replaceAll("."," ")}</strong><small>{a.target_type} · {new Date(a.created_at).toLocaleString("en-GB")}</small></div></article>)}</div>:<div className="qp-empty-state"><BarChart3 size={22}/><strong>No recorded activity yet</strong></div>}</section>}
              {tab==="customers" && <section className="qp-panel qp-ops-panel"><div className="qp-panel-head"><div><span className="qp-eyebrow">CUSTOMER DIRECTORY</span><h2>Customers</h2><p className="qp-panel-copy">Derived from customer email addresses attached to confirmed payment records.</p></div><span className="qp-badge ready">{customers.length} identified</span></div>{customers.length?<div className="qp-table-wrap"><table className="qp-payments-table"><thead><tr><th>Customer</th><th>Transactions</th><th>Gross paid</th><th>Refunded</th><th>Last payment</th></tr></thead><tbody>{customers.map(c=><tr key={c.customer_email}><td><strong>{c.customer_email}</strong></td><td>{c.transaction_count}</td><td><strong>{currency(c.gross_pence)}</strong></td><td>{currency(c.refunded_pence)}</td><td>{c.last_paid_at?new Date(c.last_paid_at).toLocaleDateString("en-GB"):"—"}</td></tr>)}</tbody></table></div>:<div className="qp-empty-state"><Users size={24}/><strong>No customer records</strong><span>Customers appear after a confirmed payment includes an email address.</span></div>}<p className="qp-ops-report-note">Standalone customer profiles, notes and marketing preferences are not active yet.</p></section>}
              {tab==="qr" && <section className="qp-panel qp-ops-panel"><div className="qp-panel-head"><div><span className="qp-eyebrow">QR MANAGEMENT</span><h2>Individual QR codes</h2><p className="qp-panel-copy">Every active employee has a unique public QR destination.</p></div><span className="qp-badge ready">{overview?.metrics.activeQrCodes||0} active</span></div>{staff.length?<div className="qp-ops-card-grid">{staff.map(person=><article className="qp-ops-card" key={person.id}><div className="qp-ops-card-top"><span className="qp-avatar">{person.display_name.slice(0,1).toUpperCase()}</span><span className={"qp-badge "+(person.qr?.active&&person.active?"ready":"paused")}>{person.qr?.active&&person.active?"Active":"Paused"}</span></div><h3>{person.display_name}</h3><p>{person.job_title||"Staff member"}</p>{person.qr?.active&&<button className="qp-secondary-button" onClick={()=>setQrPreview(person)}><QrCode size={15}/> Preview QR</button>}</article>)}</div>:<div className="qp-empty-state"><QrCode size={24}/><strong>Add staff to create QR codes</strong><button className="qp-primary-button" onClick={()=>setTab("team")}>Open team</button></div>}<p className="qp-ops-report-note">QR preview and SVG download are supported. Print templates, PNG export, regeneration history, scan analytics and location assignment remain outstanding.</p></section>}
              {tab==="links" && <section className="qp-panel qp-ops-panel"><div className="qp-panel-head"><div><span className="qp-eyebrow">PAYMENT LINKS</span><h2>Share a payment request</h2><p className="qp-panel-copy">Create reusable fixed-price or customer-choice links. Checkout is not active yet.</p></div><span className="qp-badge pending">Checkout inactive</span></div>{!isManager&&<form className="qp-operation-form" onSubmit={e=>void submitOperation(e,"payment_link")}><label>Title<input required minLength={2} value={linkForm.title} onChange={e=>setLinkForm({...linkForm,title:e.target.value})}/></label><label>Amount type<select value={linkForm.amountMode} onChange={e=>setLinkForm({...linkForm,amountMode:e.target.value})}><option value="fixed">Fixed amount</option><option value="customer_choice">Customer chooses</option></select></label>{linkForm.amountMode==="fixed"?<label>Amount (£)<input required type="number" min="0.50" step="0.01" value={linkForm.amount} onChange={e=>setLinkForm({...linkForm,amount:e.target.value})}/></label>:<><label>Minimum (£)<input type="number" min="0.50" step="0.01" value={linkForm.minimum} onChange={e=>setLinkForm({...linkForm,minimum:e.target.value})}/></label><label>Maximum (£)<input type="number" min="0.50" step="0.01" value={linkForm.maximum} onChange={e=>setLinkForm({...linkForm,maximum:e.target.value})}/></label></>}<label>Expiry date<input type="date" value={linkForm.expiresAt} onChange={e=>setLinkForm({...linkForm,expiresAt:e.target.value})}/></label><label className="qp-check-field"><input type="checkbox" checked={linkForm.allowTips} onChange={e=>setLinkForm({...linkForm,allowTips:e.target.checked})}/> Allow tips</label><label className="qp-field-wide">Description<input value={linkForm.description} onChange={e=>setLinkForm({...linkForm,description:e.target.value})}/></label><button className="qp-primary-button" type="submit" disabled={busy}>Create link <ArrowUpRight size={16}/></button></form>}{paymentLinks.length?<div className="qp-ops-list">{paymentLinks.map(link=><article className="qp-ops-list-row" key={link.id}><div><strong>{link.title}</strong><small>{link.amount_mode==="fixed"?currency(link.amount_pence||0):"Customer chooses amount"}</small><code>/link/{link.public_token}</code></div><span className={"qp-badge "+(link.active?"ready":"paused")}>{link.active?"Active":"Paused"}</span><div className="qp-ops-row-actions"><button className="qp-text-button" onClick={()=>void navigator.clipboard.writeText(window.location.origin+"/link/"+link.public_token)}>Copy</button>{!isManager&&<button className="qp-text-button" onClick={()=>void toggleOperation("payment_link",link.id,!link.active)}>{link.active?"Pause":"Activate"}</button>}<button className="qp-icon-button" onClick={()=>void deleteOperation("payment_link",link.id)} aria-label="Delete link"><Trash2 size={15}/></button></div></article>)}</div>:<div className="qp-empty-state"><Link2 size={24}/><strong>No payment links</strong></div>}</section>}
              {tab==="products" && <section className="qp-panel qp-ops-panel"><div className="qp-panel-head"><div><span className="qp-eyebrow">PRODUCT CATALOGUE</span><h2>Products and services</h2><p className="qp-panel-copy">Build a catalogue for future checkout, invoices and POS tools.</p></div><span className="qp-badge ready">{products.length} items</span></div>{!isManager&&<form className="qp-operation-form" onSubmit={e=>void submitOperation(e,"product")}><label>Name<input required minLength={2} value={productForm.name} onChange={e=>setProductForm({...productForm,name:e.target.value})}/></label><label>Price (£)<input required type="number" min="0" step="0.01" value={productForm.price} onChange={e=>setProductForm({...productForm,price:e.target.value})}/></label><label>Category<input value={productForm.category} onChange={e=>setProductForm({...productForm,category:e.target.value})}/></label><label>SKU<input value={productForm.sku} onChange={e=>setProductForm({...productForm,sku:e.target.value})}/></label><label>Stock quantity<input type="number" min="0" value={productForm.stock} onChange={e=>setProductForm({...productForm,stock:e.target.value})}/></label><button className="qp-primary-button" type="submit" disabled={busy}>Add item <Plus size={16}/></button></form>}{products.length?<div className="qp-ops-card-grid">{products.map(product=><article className="qp-ops-card" key={product.id}><div className="qp-ops-card-top"><span className="qp-ops-icon"><Package size={18}/></span><span className={"qp-badge "+(product.active?"ready":"paused")}>{product.active?"Active":"Paused"}</span></div><h3>{product.name}</h3><p>{product.category||"Uncategorised"}{product.sku?" · "+product.sku:""}</p><strong className="qp-ops-price">{currency(product.price_pence)}</strong><small>{product.track_inventory?"Stock: "+(product.stock_quantity??0):"Inventory not tracked"}</small><div className="qp-ops-card-actions"><button className="qp-text-button" onClick={()=>void toggleOperation("product",product.id,!product.active)}>{product.active?"Pause":"Activate"}</button><button className="qp-icon-button" onClick={()=>void deleteOperation("product",product.id)} aria-label="Delete product"><Trash2 size={15}/></button></div></article>)}</div>:<div className="qp-empty-state"><Package size={24}/><strong>Catalogue is empty</strong></div>}</section>}
              {tab==="invoices" && <section className="qp-panel qp-ops-panel"><div className="qp-panel-head"><div><span className="qp-eyebrow">INVOICING</span><h2>Invoices</h2><p className="qp-panel-copy">Create draft invoices. PDF generation, sending and payment collection are not enabled.</p></div><span className="qp-badge pending">Drafts only</span></div>{!isManager&&<form className="qp-operation-form" onSubmit={e=>void submitOperation(e,"invoice")}><label>Customer name<input required minLength={2} value={invoiceForm.customerName} onChange={e=>setInvoiceForm({...invoiceForm,customerName:e.target.value})}/></label><label>Customer email<input type="email" value={invoiceForm.customerEmail} onChange={e=>setInvoiceForm({...invoiceForm,customerEmail:e.target.value})}/></label><label>Subtotal (£)<input required type="number" min="0" step="0.01" value={invoiceForm.subtotal} onChange={e=>setInvoiceForm({...invoiceForm,subtotal:e.target.value})}/></label><label>Tax (£)<input type="number" min="0" step="0.01" value={invoiceForm.tax} onChange={e=>setInvoiceForm({...invoiceForm,tax:e.target.value})}/></label><label>Total (£)<input required type="number" min="0" step="0.01" value={invoiceForm.total} onChange={e=>setInvoiceForm({...invoiceForm,total:e.target.value})}/></label><label>Due date<input type="date" value={invoiceForm.dueDate} onChange={e=>setInvoiceForm({...invoiceForm,dueDate:e.target.value})}/></label><button className="qp-primary-button" type="submit" disabled={busy}>Save draft <FileText size={16}/></button></form>}{invoices.length?<div className="qp-table-wrap"><table className="qp-payments-table"><thead><tr><th>Invoice</th><th>Customer</th><th>Total</th><th>Due</th><th>Status</th><th>Action</th></tr></thead><tbody>{invoices.map(inv=><tr key={inv.id}><td><strong>{inv.invoice_number}</strong></td><td>{inv.customer_name}<small>{inv.customer_email||"No email"}</small></td><td><strong>{currency(inv.total_amount_pence)}</strong></td><td>{inv.due_date||"—"}</td><td><span className="qp-payment-status pending">{inv.status}</span></td><td>{inv.status==="draft"&&!isManager&&<button className="qp-icon-button" onClick={()=>void deleteOperation("invoice",inv.id)} aria-label="Delete draft invoice"><Trash2 size={15}/></button>}</td></tr>)}</tbody></table></div>:<div className="qp-empty-state"><FileText size={24}/><strong>No invoices yet</strong></div>}</section>}
              {tab==="locations" && <section className="qp-panel qp-ops-panel"><div className="qp-panel-head"><div><span className="qp-eyebrow">LOCATION MANAGEMENT</span><h2>Business locations</h2><p className="qp-panel-copy">Manage branches, addresses and default location.</p></div><span className="qp-badge ready">{locations.length} locations</span></div>{!isManager&&<form className="qp-operation-form" onSubmit={e=>void submitOperation(e,"location")}><label>Location name<input required minLength={2} value={locationForm.name} onChange={e=>setLocationForm({...locationForm,name:e.target.value})}/></label><label>Phone<input type="tel" value={locationForm.phone} onChange={e=>setLocationForm({...locationForm,phone:e.target.value})}/></label><label>Email<input type="email" value={locationForm.email} onChange={e=>setLocationForm({...locationForm,email:e.target.value})}/></label><label>Address<input value={locationForm.addressLine1} onChange={e=>setLocationForm({...locationForm,addressLine1:e.target.value})}/></label><label>City<input value={locationForm.city} onChange={e=>setLocationForm({...locationForm,city:e.target.value})}/></label><label>Postcode<input value={locationForm.postcode} onChange={e=>setLocationForm({...locationForm,postcode:e.target.value})}/></label><button className="qp-primary-button" type="submit" disabled={busy}>Add location <Plus size={16}/></button></form>}<div className="qp-ops-card-grid">{locations.map(loc=><article className="qp-ops-card" key={loc.id}><div className="qp-ops-card-top"><span className="qp-ops-icon"><MapPin size={18}/></span><span className={"qp-badge "+(loc.active?"ready":"paused")}>{loc.active?"Active":"Paused"}</span></div><h3>{loc.name}</h3><p>{[loc.address_line_1,loc.city,loc.postcode].filter(Boolean).join(", ")||"Address not supplied"}</p>{loc.is_default&&<small className="qp-default-label">DEFAULT LOCATION</small>}<div className="qp-ops-card-actions">{!loc.is_default&&loc.active&&<button className="qp-text-button" onClick={()=>void setDefaultLocation(loc.id)}>Make default</button>}<button className="qp-text-button" onClick={()=>void toggleOperation("location",loc.id,!loc.active)}>{loc.active?"Pause":"Reactivate"}</button></div></article>)}</div><p className="qp-ops-report-note">Staff assignment, opening hours, branch QR codes and location reporting need dedicated workflows.</p></section>}
              {tab==="team" && <section className="qp-panel">
                <div className="qp-panel-head"><div><span className="qp-eyebrow">TEAM MANAGEMENT</span><h2>Your staff</h2><p className="qp-panel-copy">Each employee receives a unique Staff ID, private passcode and individual QR profile.</p></div><span className="qp-badge ready">{staff.length} staff</span></div>
                {!isManager && <form className="qp-inline-form qp-staff-create-form" onSubmit={inviteStaff}>
                  <label>Full name <b>Required</b><input value={staffName} onChange={e=>setStaffName(e.target.value)} required minLength={2} maxLength={100} placeholder="First and last name"/></label>
                  <label>Job title / team <span>Optional</span><input value={staffJobTitle} onChange={e=>setStaffJobTitle(e.target.value)} maxLength={80} placeholder="e.g. Store assistant"/></label>
                  <label>Work email <span>Optional</span><input type="email" value={staffEmail} onChange={e=>setStaffEmail(e.target.value)} maxLength={254} placeholder="name@business.co.uk"/></label>
                  <label>Contact phone <span>Optional</span><input type="tel" value={staffPhone} onChange={e=>setStaffPhone(e.target.value)} maxLength={40} placeholder="+44…"/></label>
                  <label>Temporary staff PIN <b>Required · 6–10 digits</b><input value={staffPin} onChange={e=>setStaffPin(e.target.value)} required inputMode="numeric" minLength={6} maxLength={10} pattern="[0-9]{6,10}" placeholder="Enter a unique PIN"/></label>
                  <label>Assigned location <span>Optional</span><select value={staffLocationId} onChange={e=>setStaffLocationId(e.target.value)}><option value="">No location assigned</option>{locations.filter(location=>location.active).map(location=><option key={location.id} value={location.id}>{location.name}</option>)}</select></label>
                  <div className="qp-staff-form-foot"><ShieldCheck size={15}/> PINs are stored as a protected hash and are not shown again after creation.</div>
                  <button className="qp-primary-button" type="submit" disabled={busy}><Plus size={17}/> Add staff member</button>
                </form>}
                {!isManager && createdStaffAccess && <div className="qp-new-staff-access"><span className="qp-new-staff-icon"><ShieldCheck size={18}/></span><div><strong>{createdStaffAccess.displayName} is ready to sign in</strong><p>This is the only time the PIN is displayed. Share these credentials privately with the employee.</p><code>Staff ID: {createdStaffAccess.username}</code><code>Temporary PIN: {createdStaffAccess.pin}</code></div><button type="button" className="qp-secondary-button" onClick={()=>void navigator.clipboard.writeText(`Staff ID: ${createdStaffAccess.username}\\nTemporary PIN: ${createdStaffAccess.pin}`).then(()=>setNotice("Staff login credentials copied."))}><ArrowUpRight size={14}/> Copy credentials</button></div>}
                {staff.length===0 ? <div className="qp-empty-state"><Users size={25}/><strong>No staff added yet</strong><span>Add your first employee to create their individual QR code.</span></div> : <>
                  <div className="qp-staff-toolbar">
                    <div><span className="qp-eyebrow">STAFF DIRECTORY</span><strong>{staff.length} {staff.length===1?"profile":"profiles"}</strong></div>
                    <label className="qp-staff-search"><Search size={16}/><input value={staffSearch} onChange={e=>setStaffSearch(e.target.value)} placeholder="Search name, Staff ID or location…" aria-label="Search staff directory"/></label>
                  </div>
                  {filteredStaff.length===0 ? <div className="qp-empty-state"><Search size={22}/><strong>No matching staff</strong><span>Try another name, Staff ID or assigned location.</span></div> :
                    <div className="qp-staff-grid">{filteredStaff.map(person=><article className="qp-staff-card" key={person.id}>
                      <div className="qp-staff-card-heading"><span className="qp-avatar">{person.display_name.slice(0,1).toUpperCase()}</span><div><h3>{person.display_name}</h3><p>{person.job_title || "Staff member"}</p></div><span className={"qp-badge "+(person.active?"ready":"paused")}>{person.active?"Active":"Paused"}</span></div>
                      <div className="qp-staff-login-id"><span>STAFF LOGIN ID</span><strong>{person.username || "Not assigned"}</strong><button type="button" aria-label={`Copy Staff ID for ${person.display_name}`} onClick={()=>{if(person.username)void navigator.clipboard.writeText(person.username).then(()=>setNotice("Staff ID copied."));}}><ArrowUpRight size={13}/></button></div>
                      <div className="qp-staff-meta"><span>{person.email || "No work email"}</span><span>{person.location_name || "No location assigned"}</span><span>Added {new Date(person.created_at).toLocaleDateString("en-GB")}</span></div>
                      <div className="qp-staff-card-actions">
                        {person.qr?.active ? <button className="qp-secondary-button" onClick={()=>setQrPreview(person)}><QrCode size={15}/> QR code</button> : <span className="qp-muted-label">QR unavailable</span>}
                        {!isManager && <button className="qp-icon-button" type="button" onClick={()=>openStaffEditor(person)} aria-label={`Edit ${person.display_name}`} title="Edit staff details"><Pencil size={15}/></button>}
                        {!isManager && <button className="qp-icon-button" type="button" onClick={()=>void resetStaffPasscode(person)} disabled={busy} aria-label={`Reset passcode for ${person.display_name}`} title="Reset passcode"><KeyRound size={15}/></button>}
                        {!isManager && <button className="qp-staff-toggle" disabled={busy} onClick={()=>void toggleStaff(person)}>{person.active?"Pause access":"Reactivate"}</button>}
                      </div>
                    </article>)}</div>}
                </>}              </section>}

              {tab==="payments" && <section className="qp-panel">
                <div className="qp-panel-head qp-payments-heading"><div><span className="qp-eyebrow">PAYMENT ACTIVITY</span><h2>Business transactions</h2><p className="qp-panel-copy">Only transactions assigned to this business are shown. Provider confirmations are required before a payment is recorded.</p></div><div className="qp-payments-actions"><span className="qp-badge pending">Read-only ledger</span><button className="qp-secondary-button" type="button" onClick={()=>void downloadPaymentsCsv()} disabled={!payments.length || busy}><ArrowDownToLine size={15}/> Export CSV</button></div></div>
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
                  <div className="qp-pagination"><span>Page {paymentPage} · {paymentTotal.toLocaleString("en-GB")} total records</span><div><button className="qp-secondary-button" type="button" disabled={busy||paymentPage<=1} onClick={()=>void changePaymentPage(paymentPage-1)}>Previous</button><button className="qp-secondary-button" type="button" disabled={busy||paymentPage*100>=paymentTotal} onClick={()=>void changePaymentPage(paymentPage+1)}>Next</button></div></div>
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

      {staffEditor && <div className="qp-modal-backdrop" role="presentation" onClick={()=>setStaffEditor(null)}><section className="qp-editor-modal" role="dialog" aria-modal="true" aria-labelledby="qp-staff-editor-title" onClick={event=>event.stopPropagation()}>
        <button className="qp-modal-close" type="button" onClick={()=>setStaffEditor(null)} aria-label="Close"><X size={18}/></button>
        <span className="qp-eyebrow">TEAM / STAFF PROFILE</span><h2 id="qp-staff-editor-title">Edit {staffEditor.display_name}</h2>
        <p>Update the employee's contact details and the location they belong to.</p>
        <form className="qp-editor-form" onSubmit={saveStaffEditor}>
          <label>Full name<input required minLength={2} maxLength={100} value={staffEditForm.displayName} onChange={event=>setStaffEditForm({...staffEditForm,displayName:event.target.value})}/></label>
          <label>Work email<input type="email" maxLength={254} value={staffEditForm.email} onChange={event=>setStaffEditForm({...staffEditForm,email:event.target.value})}/></label>
          <label>Contact phone<input type="tel" maxLength={40} value={staffEditForm.phone} onChange={event=>setStaffEditForm({...staffEditForm,phone:event.target.value})}/></label>
          <label>Job title<input maxLength={80} value={staffEditForm.jobTitle} onChange={event=>setStaffEditForm({...staffEditForm,jobTitle:event.target.value})}/></label>
          <label>Assigned location<select value={staffEditForm.locationId} onChange={event=>setStaffEditForm({...staffEditForm,locationId:event.target.value})}><option value="">No location assigned</option>{locations.map(location=><option key={location.id} value={location.id}>{location.name}{location.active?"":" · Paused"}</option>)}</select></label>
          <div className="qp-editor-actions"><button className="qp-secondary-button" type="button" onClick={()=>setStaffEditor(null)}>Cancel</button><button className="qp-primary-button" type="submit" disabled={busy}>{busy?"Saving…":"Save staff profile"} <ArrowUpRight size={16}/></button></div>
        </form>
      </section></div>}

      {resetPasscode && <div className="qp-modal-backdrop" role="presentation" onClick={()=>setResetPasscode(null)}><section className="qp-editor-modal qp-pin-modal" role="dialog" aria-modal="true" aria-labelledby="qp-pin-reset-title" onClick={event=>event.stopPropagation()}>
        <button className="qp-modal-close" type="button" onClick={()=>setResetPasscode(null)} aria-label="Close"><X size={18}/></button>
        <span className="qp-eyebrow">ONE-TIME CREDENTIALS</span><h2 id="qp-pin-reset-title">New passcode created</h2>
        <p>Give these details directly to {resetPasscode.displayName}. The old passcode no longer works. This new passcode will not be displayed again after you close this window.</p>
        <div className="qp-pin-credential"><small>STAFF ID</small><strong>{resetPasscode.username}</strong></div>
        <div className="qp-pin-credential"><small>TEMPORARY PASSCODE</small><strong>{resetPasscode.pin}</strong></div>
        <button className="qp-primary-button qp-copy-credentials" type="button" onClick={()=>void navigator.clipboard.writeText(`Staff ID: ${resetPasscode.username}\nTemporary passcode: ${resetPasscode.pin}`).then(()=>setNotice("New staff credentials copied."))}><ArrowDownToLine size={16}/> Copy credentials</button>
      </section></div>}

      {qrPreview && <div className="qp-modal-backdrop" role="presentation" onClick={()=>setQrPreview(null)}><section className="qp-qr-modal" role="dialog" aria-modal="true" aria-label="Staff QR code" onClick={e=>e.stopPropagation()}>
        <button className="qp-modal-close" onClick={()=>setQrPreview(null)} aria-label="Close"><X size={18}/></button>
        <span className="qp-eyebrow">INDIVIDUAL STAFF QR</span><h2>{qrPreview.display_name}</h2>
        <div className="qp-qr-canvas"><QRCodeSVG value={typeof window!=="undefined" && qrPreview.qr ? window.location.origin+"/pay/"+qrPreview.qr.public_token : "QuickPay"} size={260} level="H" includeMargin/></div>
        <p>Customers can scan this code to open this staff member's business payment profile.</p>
        {qrPreview.username && <div className="qp-staff-login-id qp-staff-login-id-modal"><span>STAFF LOGIN ID</span><strong>{qrPreview.username}</strong><button type="button" onClick={()=>void navigator.clipboard.writeText(qrPreview.username!).then(()=>setNotice("Staff ID copied."))}><ArrowUpRight size={13}/> Copy ID</button></div>}
        <div className="qp-qr-actions">
          <button className="qp-secondary-button" onClick={()=>{const url=window.location.origin+"/pay/"+qrPreview.qr?.public_token;void navigator.clipboard.writeText(url).then(()=>setNotice("QR link copied."));}}><ArrowDownToLine size={16}/> Copy QR link</button>
          <button className="qp-secondary-button" onClick={()=>void downloadQrPng()}><ArrowDownToLine size={16}/> Download PNG</button>
          <button className="qp-secondary-button" onClick={()=>{const svg=document.querySelector(".qp-qr-canvas svg");if(!svg)return;const data=new XMLSerializer().serializeToString(svg);const url=URL.createObjectURL(new Blob([data],{type:"image/svg+xml;charset=utf-8"}));const anchor=document.createElement("a");anchor.href=url;anchor.download="quickpay-"+qrPreview.display_name.toLowerCase().replace(/[^a-z0-9]+/g,"-")+"-qr.svg";anchor.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);}}><ArrowDownToLine size={16}/> SVG</button>
          <button className="qp-secondary-button" onClick={printQr}><Printer size={16}/> Print QR</button>
        </div>
        <small>This QR opens the staff profile. Payments remain unavailable until the business provider account is approved and activated.</small>
      </section></div>}

      {commandOpen && <div className="qp-command-backdrop" role="presentation" onClick={()=>setCommandOpen(false)}><section className="qp-command-palette" role="dialog" aria-modal="true" aria-label="Quick navigation" onClick={event=>event.stopPropagation()}>
        <div className="qp-command-input"><Search size={19}/><input ref={commandInputRef} value={commandQuery} onChange={event=>setCommandQuery(event.target.value)} placeholder="Where would you like to go?" aria-label="Search workspace sections"/><kbd>ESC</kbd></div>
        <div className="qp-command-results"><span className="qp-command-caption">WORKSPACE SECTIONS</span>
          {tabs.filter(item=>`${item.label} ${item.id}`.toLowerCase().includes(commandQuery.trim().toLowerCase())).map(item=><button type="button" key={item.id} onClick={()=>{setTab(item.id);setCommandOpen(false);setQrPreview(null);setMobileNavOpen(false);}}>
            <span className="qp-command-result-icon"><item.icon size={17}/></span><strong>{item.label}</strong><small>{navGroups.find(group=>group.items.some(nav=>nav.id===item.id))?.label}</small><ArrowUpRight size={15}/>
          </button>)}
          {!tabs.some(item=>`${item.label} ${item.id}`.toLowerCase().includes(commandQuery.trim().toLowerCase())) && <p className="qp-command-empty">No matching section. Try payments, team, products or reports.</p>}
        </div>
        <footer><span>TYPE TO FILTER</span><span><kbd>ESC</kbd> CLOSE</span><span><kbd>CTRL</kbd><kbd>K</kbd> OPEN</span></footer>
      </section></div>}
    </main>
  );
}
