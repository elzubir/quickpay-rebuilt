"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import {
  Activity, ArrowDownToLine, ArrowUpRight, Banknote, BarChart3, Bell, Building2, BookOpen, Check, ChevronDown, CircleHelp,
  CreditCard, FileText, LayoutDashboard, Link2, LogOut, MapPin, Package, Palette, Plus, QrCode, Receipt, Settings2,
  ShieldCheck, Store, Trash2, Users, UserRound, Wallet, X, Menu, KeyRound, Pencil, Printer, Search, Smartphone
} from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import { forgetBusinessSession, hasActiveTabSession, readJwtSessionId, rememberBusinessSession } from "@/lib/session-preferences";
import RememberedDevices from "@/components/RememberedDevices";
import QuickPayBrand from "@/components/QuickPayBrand";
import QuickPayIcon from "@/components/QuickPayIcon";

import "../business.css";
import "./dashboard.css";
import "./ux.css";
import "./premium.css";
import "./home-v3.css";
import "./polish.css";
import "./studio.css";
import "./workspace-v4.css";
import "./dashboard-redesign.css";
import "./payment-first.css";
import "./tutorials.css";
import "./workspace-polish.css";
import "./workspace-next.css";
import "./workspace-refinement.css";
import "./team-management.css";
import "./reports.css";
import "./workspace-motion-fix.css";
import "./tap-to-pay.css";
import "./workspace-official.css";
import "./interface-quality.css";

const QUICKPAY_BUILD_COMMIT = process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA || "";

type Business = {
  id: string; name: string; legal_name?: string | null; business_type?: string; industry?: string | null; business_description?: string | null;
  website_url?: string | null; company_number?: string | null; slug: string; status: string; role: string;
  roleName?: string; roleSystemKey?: string | null; permissions?: Record<string, boolean>;
  logo_url?: string | null; brand_primary_color?: string; brand_accent_color?: string;
  support_email?: string | null; support_phone?: string | null;
};
type StaffMember = {
  id: string; membership_id: string; role_id?: string | null; role_name?: string; role_system_key?: string | null;
  username?: string; display_name: string; email?: string | null; phone?: string | null; job_title?: string | null; department?: string | null; active: boolean; created_at: string;
  qr: { public_token: string; active: boolean } | null; business_location_id?: string | null; location_name?: string | null;
  removed_at?: string | null; removed_by?: string | null; suspended_at?: string | null; last_active_at?: string | null;
};
type QrCodeRow = {
  id: string; qrType: "business" | "member" | "location"; membershipId: string | null;
  locationId: string | null; publicToken: string; active: boolean; createdAt: string; name: string;
};
type QrPreview = {
  display_name: string; qr: { public_token: string; active: boolean } | null;
  typeLabel: string; description: string;
};
type BusinessReportData = {
  start: string; end: string; paidCount: number; grossPence: number;
  refundedPence: number; taxPence: number; netPence: number; averagePence: number;
  byDay: { day: string; paidCount: number; grossPence: number; netPence: number }[];
  byMember: { membershipId: string | null; displayName: string; paidCount: number; grossPence: number; refundedPence: number; netPence: number }[];
  byLocation: { locationId: string | null; displayName: string; paidCount: number; grossPence: number; netPence: number }[];
};
type TeamRole = {
  id: string; name: string; description: string; system_key: string | null; is_system: boolean;
  is_assignable: boolean; archived_at: string | null; permission_keys: string[]; member_count: number;
};
type TeamPermission = { permission_key: string; label: string; description: string; category: string; sensitive: boolean };
type TeamCapabilitySet = { canInvite: boolean; canManageMembers: boolean; canManageRoles: boolean; canViewActivity: boolean };
type TeamInvitation = {
  id: string; invited_email: string; display_name: string; job_title: string | null; status: string;
  expires_at: string; created_at: string; role_id: string; role_name: string;
};
type Overview = {
  business: Business; role: string;
  providers: { provider: string; connection_status: string; details_submitted: boolean; charges_enabled: boolean; payouts_enabled: boolean; tax_enabled: boolean; livemode: boolean }[];
  metrics: { activeStaff: number; activeQrCodes: number; transactions: number; locations: { id: string; name: string; address_line_1: string | null; address_line_2: string | null; city: string | null; postcode: string | null; country_code: string; is_default: boolean }[] };
};
type ProviderStatus = {
  provider: string; hasConnectedAccount: boolean; accountReferenceLast4: string | null;
  connection_status: string; details_submitted: boolean; charges_enabled: boolean; payouts_enabled: boolean;
  livemode: boolean; account_api_version: string; dashboard: string | null; fees_collector: string | null;
  losses_collector: string | null; requirements_due: unknown[]; disabled_reason: string | null; last_synced_at: string | null;
};
type PaymentRow = {
  id: string; amountPence: number; subtotalPence: number; taxAmountPence: number; totalAmountPence: number;
  refundedPence: number; tipPence: number; refundPending: boolean; refundablePence: number;
  currency: string; status: string; reference: string | null; staffName: string;
  customerEmail: string | null; paidAt: string | null; createdAt: string;
};

type PaymentNotificationRow = {
  id: string; paymentId: string | null; category: "dispute" | "payout" | "refund";
  severity: "info" | "warning" | "urgent"; title: string; message: string;
  readAt: string | null; createdAt: string;
};
type DisputeRow = {
  id: string; paymentId: string; providerReference: string; amountPence: number; currency: string;
  reason: string | null; status: string; evidenceDueAt: string | null; isChargeRefundable: boolean | null;
  createdAt: string | null; closedAt: string | null; paymentReference: string; staffName: string;
};
type PayoutAmount = { amount: number; currency: string };
type PayoutRow = {
  id: string; amount: number; currency: string; status: string; arrivalAt: string | null; createdAt: string | null;
  method: string; type: string; description: string | null; failureCode: string | null;
};
type PayoutSnapshot = {
  testMode: boolean; refreshedAt: string; balance: {
    available: PayoutAmount[]; pending: PayoutAmount[]; instantAvailable: PayoutAmount[];
  } | null; payouts: PayoutRow[]; stale: boolean;
};
type PayoutBreakdown = {
  payout: { id: string; amountPence: number; currency: string; status: string; arrivalDate: string | null };
  summary: {
    transactionCount: number; totalAmountPence: number; totalFeesPence: number; totalNetPence: number;
    payoutAmountPence: number; differencePence: number; complete: boolean; matched: boolean;
  };
  transactions: {
    id: string; type: string; description: string | null; sourceId: string | null;
    amountPence: number; feePence: number; netPence: number; currency: string;
    status: string; createdAt: string; availableAt: string | null;
  }[];
};
type PaymentDetails = {
  payment: {
    id: string; amountPence: number; subtotalPence: number; taxAmountPence: number; totalAmountPence: number;
    tipPence: number; refundedPence: number; currency: string; status: string; reference: string | null;
    staffName: string; customerEmail: string | null; paidAt: string | null; createdAt: string; provider: string;
  };
  refunds: { id: string; providerRefundReference: string | null; amountPence: number; status: string; createdAt: string; updatedAt: string }[];
  disputes: { id: string; providerDisputeReference: string; amountPence: number; currency: string; reason: string | null; status: string; evidenceDueAt: string | null; isChargeRefundable: boolean | null; createdAt: string | null; closedAt: string | null }[];
  receiptUrl: string | null;
};
type ProductRow = { id: string; name: string; description: string | null; category: string | null; sku: string | null; price_pence: number; active: boolean; track_inventory: boolean; stock_quantity: number | null };
type PaymentLinkRow = { id: string; title: string; description: string | null; amount_mode: "fixed" | "customer_choice"; amount_pence: number | null; public_token: string; active: boolean; allow_tips: boolean; expires_at: string | null; created_at: string };
type InvoiceRow = { id: string; invoice_number: string; customer_name: string; customer_email: string | null; subtotal_pence: number; tax_amount_pence: number; total_amount_pence: number; status: string; due_date: string | null; created_at: string };
type CustomerRow = { customer_email: string; transaction_count: number; gross_pence: number; refunded_pence: number; last_paid_at: string | null };
type LocationRow = {
  id: string; name: string; address_line_1: string | null; address_line_2?: string | null;
  city: string | null; postcode: string | null; phone?: string | null; email?: string | null;
  timezone?: string; opening_hours?: Record<string, { open?: string; close?: string; closed?: boolean }>;
  is_default: boolean; active: boolean;
};

type TabId = "overview" | "tutorials" | "payments" | "disputes" | "tap" | "payouts" | "links" | "invoices" | "customers" | "products" | "team" | "qr" | "locations" | "reports" | "activity" | "settings" | "account";
type NavItem = { id: TabId; label: string; icon: LucideIcon };
type NavGroup = { label: string; items: NavItem[] };

const navGroups: NavGroup[] = [
  { label: "Workspace", items: [{ id: "overview", label: "Overview", icon: LayoutDashboard }] },
  { label: "Get started", items: [{ id: "tutorials", label: "Guides & tutorials", icon: BookOpen }] },
  { label: "Collect", items: [
    { id: "tap", label: "Tap to Pay", icon: Smartphone },
    { id: "links", label: "Payment links", icon: Link2 },
    { id: "qr", label: "QR codes", icon: QrCode }
  ] },
  { label: "Payments", items: [
    { id: "payments", label: "Transactions", icon: Receipt },
    { id: "payouts", label: "Payouts", icon: Wallet },
    { id: "disputes", label: "Disputes", icon: ShieldCheck }
  ] },
  { label: "Business", items: [
    { id: "products", label: "Menu & items", icon: Package },
    { id: "customers", label: "Customers", icon: Users },
    { id: "invoices", label: "Invoices", icon: FileText },
    { id: "locations", label: "Locations", icon: MapPin }
  ] },
  { label: "Insights", items: [
    { id: "reports", label: "Reports", icon: BarChart3 },
    { id: "activity", label: "Activity", icon: Activity }
  ] },
  { label: "People", items: [{ id: "team", label: "Team access", icon: Users }] },
  { label: "Settings", items: [
    { id: "settings", label: "Business settings", icon: Settings2 },
    { id: "account", label: "Security", icon: ShieldCheck }
  ] }
];
const tabs: NavItem[] = navGroups.flatMap(group => group.items);
const iconFallbacks: Record<TabId, string> = { overview:"LayoutDashboard", tutorials:"BookOpen", tap:"Smartphone", payments:"Receipt", disputes:"ShieldCheck", payouts:"Wallet", links:"Link2", invoices:"FileText", customers:"Users", products:"Package", team:"Users", qr:"QrCode", locations:"MapPin", reports:"BarChart3", activity:"Activity", settings:"Settings2", account:"ShieldCheck" };
const tabPermissions: Record<TabId, string | null> = {
  overview: "overview.view", tutorials: "overview.view", tap: "tap.view",
  payments: "payments.view", disputes: "disputes.view", payouts: "payouts.view",
  links: "links.view", invoices: "invoices.view", customers: "customers.view_sensitive",
  products: "products.view", team: "team.view", qr: "qr.view", locations: "locations.view",
  reports: "reports.view", activity: "activity.view", settings: "settings.view", account: null
};

function currency(pence: number) {
  return (pence / 100).toLocaleString("en-GB", { style: "currency", currency: "GBP" });
}

export default function BusinessDashboardPage() {
  const router = useRouter();
  const [session, setSession] = useState<{ access_token: string } | null>(null);
  const [accountEmail, setAccountEmail] = useState("");
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [business, setBusiness] = useState<Business | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [providerStatus, setProviderStatus] = useState<ProviderStatus | null>(null);
  const [stripeConnectEnabled, setStripeConnectEnabled] = useState(false);
  const [stripeConnectTestOnly, setStripeConnectTestOnly] = useState(true);
  const [stripeConnectSetupIssues, setStripeConnectSetupIssues] = useState<string[]>([]);
  const [stripeConnectWebhookEndpoints, setStripeConnectWebhookEndpoints] = useState<{
    connectedAccounts: string; accountStatusEvents: string;
  } | null>(null);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [disputes, setDisputes] = useState<DisputeRow[]>([]);
  const [paymentNotifications, setPaymentNotifications] = useState<PaymentNotificationRow[]>([]);
  const [paymentNotificationsLoading, setPaymentNotificationsLoading] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const notificationsRef = useRef<HTMLDivElement | null>(null);
  const [payoutSnapshot, setPayoutSnapshot] = useState<PayoutSnapshot | null>(null);
  const [payoutLoading, setPayoutLoading] = useState(false);
  const [payoutError, setPayoutError] = useState("");
  const [payoutBreakdown, setPayoutBreakdown] = useState<PayoutBreakdown | null>(null);
  const [payoutBreakdownLoading, setPayoutBreakdownLoading] = useState(false);
  const [payoutBreakdownError, setPayoutBreakdownError] = useState("");
  const [refundDraft, setRefundDraft] = useState<{ payment: PaymentRow; amount: string } | null>(null);
  const [paymentDetails, setPaymentDetails] = useState<PaymentDetails | null>(null);
  const [paymentDetailLoading, setPaymentDetailLoading] = useState(false);
  const [paymentSummary, setPaymentSummary] = useState({ transactionCount: 0, paidCount: 0, grossPence: 0, refundedPence: 0, taxRecordedPence: 0, netPence: 0 });
  const [paymentPage, setPaymentPage] = useState(1);
  const [paymentTotal, setPaymentTotal] = useState(0);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [paymentLinks, setPaymentLinks] = useState<PaymentLinkRow[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [locations, setLocations] = useState<LocationRow[]>([]);
  const [activity, setActivity] = useState<{id:string;action:string;target_type:string;target_id?:string|null;created_at:string}[]>([]);
  const [productForm, setProductForm] = useState({ name: "", description: "", price: "", category: "", sku: "", stock: "" });
  const [linkForm, setLinkForm] = useState({ title: "", description: "", amountMode: "fixed", amount: "", minimum: "", maximum: "", expiresAt: "", allowTips: false });
  const [invoiceForm, setInvoiceForm] = useState({ customerName: "", customerEmail: "", subtotal: "", tax: "0", total: "", dueDate: "" });
  const [locationForm, setLocationForm] = useState({ name: "", addressLine1: "", city: "", postcode: "", phone: "", email: "" });
  const [editingLocationId, setEditingLocationId] = useState<string | null>(null);
  const [locationEditForm, setLocationEditForm] = useState({
    name: "", addressLine1: "", addressLine2: "", city: "", postcode: "", phone: "", email: "",
    timezone: "Europe/London", openingHoursJson: "{}"
  });
  const [qrAnalytics, setQrAnalytics] = useState<{
    allTimeScans: number; scans7d: number; scans30d: number; capped: boolean;
    staff: { staffId: string; displayName: string; scans: number }[];
    locations?: { locationId: string; displayName: string; scans: number }[];
    payments30d?: { count: number; netPence: number; sampleCapped?: boolean };
  } | null>(null);
  const [qrCodes, setQrCodes] = useState<QrCodeRow[]>([]);
  const [reportRange, setReportRange] = useState<"7d"|"30d"|"90d"|"365d"|"all">("30d");
  const [reportData, setReportData] = useState<BusinessReportData | null>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [tab, setTab] = useState<TabId>("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  type DashboardWidgetKey = "welcome" | "shortcuts" | "metrics" | "performance" | "activity";
  const dashboardWidgetLabels: Record<DashboardWidgetKey, string> = {
    welcome: "Business welcome", shortcuts: "Quick actions", metrics: "Performance metrics",
    performance: "Payment activity & checklist", activity: "Latest transactions & workspace activity"
  };
  const defaultDashboardWidgets: DashboardWidgetKey[] = ["welcome", "shortcuts", "metrics", "performance", "activity"];
  const [dashboardWidgetOrder, setDashboardWidgetOrder] = useState<DashboardWidgetKey[]>(defaultDashboardWidgets);
  const [dashboardWidgetVisibility, setDashboardWidgetVisibility] = useState<Record<DashboardWidgetKey, boolean>>({
    welcome: true, shortcuts: true, metrics: true, performance: true, activity: true
  });
  const [dashboardCustomisationOpen, setDashboardCustomisationOpen] = useState(false);
  useEffect(() => {
    if (!business?.id) return;
    try {
      const saved = JSON.parse(window.localStorage.getItem(`quickpay-dashboard-layout:${business.id}`) || "null");
      if (!saved || typeof saved !== "object") {
        setDashboardWidgetOrder(defaultDashboardWidgets);
        setDashboardWidgetVisibility({ welcome: true, shortcuts: true, metrics: true, performance: true, activity: true });
        return;
      }
      const order = Array.isArray(saved.order) ? saved.order.filter((key: unknown): key is DashboardWidgetKey => defaultDashboardWidgets.includes(key as DashboardWidgetKey)) : [];
      setDashboardWidgetOrder([...order, ...defaultDashboardWidgets.filter(key => !order.includes(key))]);
      setDashboardWidgetVisibility({ welcome: true, shortcuts: true, metrics: true, performance: true, activity: true, ...(saved.visibility || {}) });
    } catch {
      setDashboardWidgetOrder(defaultDashboardWidgets);
      setDashboardWidgetVisibility({ welcome: true, shortcuts: true, metrics: true, performance: true, activity: true });
    }
  }, [business?.id]);
  const saveDashboardLayout = (order: DashboardWidgetKey[], visibility: Record<DashboardWidgetKey, boolean>) => {
    setDashboardWidgetOrder(order);
    setDashboardWidgetVisibility(visibility);
    if (business?.id) window.localStorage.setItem(`quickpay-dashboard-layout:${business.id}`, JSON.stringify({ order, visibility }));
  };
  const moveDashboardWidget = (key: DashboardWidgetKey, direction: -1 | 1) => {
    const index = dashboardWidgetOrder.indexOf(key);
    const nextIndex = index + direction;
    if (index < 0 || nextIndex < 0 || nextIndex >= dashboardWidgetOrder.length) return;
    const next = [...dashboardWidgetOrder];
    [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
    saveDashboardLayout(next, dashboardWidgetVisibility);
  };
  const [completedGuides, setCompletedGuides] = useState<string[]>([]);
  const [expandedGuide, setExpandedGuide] = useState<string>("business-profile");
  useEffect(() => { try { const saved = JSON.parse(window.localStorage.getItem("quickpay-guide-progress") || "[]"); if (Array.isArray(saved)) setCompletedGuides(saved.filter((item): item is string => typeof item === "string")); } catch { setCompletedGuides([]); } }, []);

  // Keep an already-open workspace in sync with new production deployments.
  // Vercel exposes the build SHA at build time and this endpoint reports the
  // currently active deployment at runtime. Reload only when the versions differ.
  useEffect(() => {
    if (!QUICKPAY_BUILD_COMMIT) return;

    let disposed = false;
    let checking = false;
    let updatePending = false;
    let reloadTimer: number | null = null;

    const isEditing = () => {
      const active = document.activeElement;
      const focusedInForm = active instanceof HTMLElement && Boolean(active.closest("form"));
      const editingText = active instanceof HTMLInputElement ||
        active instanceof HTMLTextAreaElement ||
        active instanceof HTMLSelectElement ||
        (active instanceof HTMLElement && active.isContentEditable);
      return focusedInForm || editingText ||
        Boolean(document.querySelector(".qp-modal-backdrop, .qp-command-backdrop"));
    };

    const reloadWhenSafe = () => {
      if (disposed || !updatePending || document.visibilityState !== "visible" || isEditing()) return;
      if (reloadTimer !== null) window.clearTimeout(reloadTimer);
      reloadTimer = window.setTimeout(() => {
        if (!disposed && updatePending && document.visibilityState === "visible" && !isEditing()) {
          window.location.reload();
        }
      }, 900);
    };

    const checkForDeployment = async () => {
      if (disposed || checking || document.visibilityState !== "visible") return;
      checking = true;
      try {
        const response = await fetch("/api/deployment-version", {
          cache: "no-store",
          headers: { "Cache-Control": "no-cache" }
        });
        if (!response.ok) return;
        const result = await response.json() as { commitSha?: string | null };
        if (result.commitSha && result.commitSha !== QUICKPAY_BUILD_COMMIT) {
          updatePending = true;
          reloadWhenSafe();
        }
      } catch {
        // A temporary network issue should never interrupt workspace use.
      } finally {
        checking = false;
      }
    };

    const onFocusOut = () => {
      if (updatePending) reloadWhenSafe();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void checkForDeployment();
        if (updatePending) reloadWhenSafe();
      }
    };

    const interval = window.setInterval(() => {
      void checkForDeployment();
      if (updatePending) reloadWhenSafe();
    }, 60_000);

    document.addEventListener("focusout", onFocusOut);
    document.addEventListener("visibilitychange", onVisibilityChange);
    void checkForDeployment();

    return () => {
      disposed = true;
      window.clearInterval(interval);
      document.removeEventListener("focusout", onFocusOut);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (reloadTimer !== null) window.clearTimeout(reloadTimer);
    };
  }, []);
  useEffect(() => {
    const readViewFromUrl = () => {
      const requested = new URLSearchParams(window.location.search).get("view");
      setTab(tabs.some(item => item.id === requested) ? requested as TabId : "overview");
      setSidebarOpen(false);
    };
    readViewFromUrl();
    window.addEventListener("popstate", readViewFromUrl);
    return () => window.removeEventListener("popstate", readViewFromUrl);
  }, []);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [newBusinessName, setNewBusinessName] = useState("");
  const [newBusinessLegalName, setNewBusinessLegalName] = useState("");
  const [newBusinessType, setNewBusinessType] = useState("sole_trader");
  const [newBusinessIndustry, setNewBusinessIndustry] = useState("Retail");
  const [newBusinessDescription, setNewBusinessDescription] = useState("");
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
  const [staffDepartment, setStaffDepartment] = useState("");
  const [staffLocationId, setStaffLocationId] = useState("");
  const [staffRoleId, setStaffRoleId] = useState("");
  const [teamRoles, setTeamRoles] = useState<TeamRole[]>([]);
  const [teamPermissions, setTeamPermissions] = useState<TeamPermission[]>([]);
  const [teamCapabilities, setTeamCapabilities] = useState<TeamCapabilitySet>({ canInvite: false, canManageMembers: false, canManageRoles: false, canViewActivity: false });
  const [teamAuditActivity, setTeamAuditActivity] = useState<{id:string;actor_name:string;action:string;target_type:string;target_id:string|null;details:Record<string,unknown>;created_at:string}[]>([]);
  const [teamSection, setTeamSection] = useState<"members" | "invitations" | "roles" | "activity">("members");
  const [roleDraft, setRoleDraft] = useState<{id:string;name:string;description:string;permissionKeys:string[]}>({ id:"", name:"", description:"", permissionKeys:["overview.view","payments.view"] });
  const [pendingInvitations, setPendingInvitations] = useState<TeamInvitation[]>([]);
  const [profileName, setProfileName] = useState("");
  const [profileLegalName, setProfileLegalName] = useState("");
  const [profileBusinessType, setProfileBusinessType] = useState("sole_trader");
  const [profileIndustry, setProfileIndustry] = useState("");
  const [profileDescription, setProfileDescription] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [companyNumber, setCompanyNumber] = useState("");
  const [addressLine1, setAddressLine1] = useState("");
  const [addressLine2, setAddressLine2] = useState("");
  const [city, setCity] = useState("");
  const [postcode, setPostcode] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [primaryColor, setPrimaryColor] = useState("#405CF5");
  const [accentColor, setAccentColor] = useState("#FF805C");
  const [supportEmail, setSupportEmail] = useState("");
  const [supportPhone, setSupportPhone] = useState("");
  const [paymentSearch, setPaymentSearch] = useState("");
  const [paymentStatusFilter, setPaymentStatusFilter] = useState("all");
  const [paymentRange, setPaymentRange] = useState("all");
  const [qrPreview, setQrPreview] = useState<QrPreview | null>(null);
  const [staffSearch, setStaffSearch] = useState("");
  const [staffStatusFilter, setStaffStatusFilter] = useState<"all"|"active"|"paused"|"removed">("all");
  const [staffEditor, setStaffEditor] = useState<StaffMember | null>(null);
  const [staffEditForm, setStaffEditForm] = useState({ displayName: "", email: "", phone: "", jobTitle: "", department: "", locationId: "" });
  const [removedStaffCandidate, setRemovedStaffCandidate] = useState<StaffMember | null>(null);
  const [businessDeleteOpen, setBusinessDeleteOpen] = useState(false);
  const [businessDeleteName, setBusinessDeleteName] = useState("");
  const [businessDeletePhrase, setBusinessDeletePhrase] = useState("");
  const [businessDeletePassword, setBusinessDeletePassword] = useState("");
  const [accountDeleteOpen, setAccountDeleteOpen] = useState(false);
  const [accountDeleteEmail, setAccountDeleteEmail] = useState("");
  const [accountDeletePhrase, setAccountDeletePhrase] = useState("");
  const [accountDeletePassword, setAccountDeletePassword] = useState("");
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
        setRemovedStaffCandidate(null);
        setBusinessDeleteOpen(false);
        setAccountDeleteOpen(false);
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

  function navigateTab(nextTab: TabId) {
    setSidebarOpen(false);
    setNotificationsOpen(false);
    setQrPreview(null);
    const nextUrl = new URL(window.location.href);
    if (nextUrl.searchParams.get("view") !== nextTab) {
      nextUrl.searchParams.set("view", nextTab);
      window.history.pushState({ quickpayView: nextTab }, "", nextUrl);
    }
    if (nextTab !== tab) setTab(nextTab);
  }

  const requestHeaders = useCallback((token: string, businessId?: string) => ({
    Authorization: "Bearer " + token,
    ...(businessId ? { "x-business-id": businessId } : {})
  }), []);


  const loadPayments = useCallback(async (requestedPage = paymentPage) => {
    if (!session || !business) return;
    setPaymentLoading(true);
    const params = new URLSearchParams({
      page: String(requestedPage),
      pageSize: "100",
      status: paymentStatusFilter,
      range: paymentRange,
      search: paymentSearch.trim()
    });
    try {
      const response = await fetch("/api/businesses/payments?" + params.toString(), {
        headers: requestHeaders(session.access_token, business.id),
        cache: "no-store"
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load payments.");
      setPayments(data.payments || []);
      setPaymentSummary(data.summary || { transactionCount: 0, paidCount: 0, grossPence: 0, refundedPence: 0, taxRecordedPence: 0, netPence: 0 });
      setPaymentPage(data.pagination?.page || requestedPage);
      setPaymentTotal(data.pagination?.total || 0);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to load payments.");
    } finally {
      setPaymentLoading(false);
    }
  }, [session?.access_token, business?.id, paymentPage, paymentStatusFilter, paymentRange, paymentSearch, requestHeaders]);

  useEffect(() => {
    if (!session || !business) return;
    const timer = window.setTimeout(() => { void loadPayments(paymentPage); }, 250);
    return () => window.clearTimeout(timer);
  }, [session?.access_token, business?.id, paymentPage, paymentStatusFilter, paymentRange, paymentSearch, loadPayments]);

  async function refreshPayouts() {
    if (!session || !business) return;
    setPayoutLoading(true);
    setPayoutError("");
    try {
      const response = await fetch("/api/businesses/payouts", {
        headers: requestHeaders(session.access_token, business.id),
        cache: "no-store"
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Payout information is not available.");
      setPayoutSnapshot(data as PayoutSnapshot);
    } catch (error) {
      setPayoutError(error instanceof Error ? error.message : "Unable to refresh payout information.");
      setPayoutSnapshot(null);
    } finally {
      setPayoutLoading(false);
    }
  }

  async function openPayoutBreakdown(payoutId: string) {
    if (!session || !business) return;
    setPayoutBreakdownLoading(true);
    setPayoutBreakdownError("");
    setPayoutBreakdown(null);
    try {
      const response = await fetch("/api/businesses/payouts/" + encodeURIComponent(payoutId) + "/transactions", {
        headers: requestHeaders(session.access_token, business.id),
        cache: "no-store"
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load payout transactions.");
      setPayoutBreakdown(data as PayoutBreakdown);
    } catch (error) {
      setPayoutBreakdownError(error instanceof Error ? error.message : "Unable to load payout transactions.");
    } finally {
      setPayoutBreakdownLoading(false);
    }
  }


  useEffect(() => {
    if (tab === "payouts" && session && business) void refreshPayouts();
  }, [tab, session?.access_token, business?.id]);

  const loadBusiness = useCallback(async (token: string, businessId: string) => {
    const headers = requestHeaders(token, businessId);
    const [overviewResponse, teamResponse, paymentsResponse, operationsResponse, invitationsResponse, providerResponse, disputesResponse, notificationsResponse, rolesResponse, teamActivityResponse] = await Promise.all([
      fetch("/api/businesses/current", { headers }),
      fetch("/api/businesses/team", { headers }),
      fetch("/api/businesses/payments?page=1&pageSize=100", { headers }),
      fetch("/api/businesses/operations", { headers }),
      fetch("/api/businesses/invitations", { headers }),
      fetch("/api/businesses/provider", { headers }),
      fetch("/api/businesses/disputes", { headers }),
      fetch("/api/businesses/payment-notifications", { headers }),
      fetch("/api/businesses/roles", { headers }),
      fetch("/api/businesses/team/activity?limit=50", { headers })
    ]);
    const [overviewData, teamData, paymentsData, operationsData, invitationsData, providerData, disputesData, notificationsData, rolesData, teamActivityData] = await Promise.all([
      overviewResponse.json(), teamResponse.json(), paymentsResponse.json(), operationsResponse.json(),
      invitationsResponse.json(), providerResponse.json(), disputesResponse.json(), notificationsResponse.json(), rolesResponse.json(), teamActivityResponse.json()
    ]);
    if (!overviewResponse.ok) throw new Error(overviewData.error || "Unable to load this business.");
    if (!paymentsResponse.ok && paymentsResponse.status !== 403) throw new Error(paymentsData.error || "Unable to load business payments.");
    if (!operationsResponse.ok && operationsResponse.status !== 403) throw new Error(operationsData.error || "Unable to load business tools.");
    setOverview(overviewData);
    setProviderStatus(providerResponse.ok ? (providerData.providers || []).find((item: ProviderStatus) => item.provider === "stripe") || null : null);
    setStripeConnectEnabled(providerResponse.ok && providerData.connectEnabled === true);
    setStripeConnectTestOnly(providerResponse.ok ? providerData.testModeOnly === true : true);
    const connectSetup = providerResponse.ok ? providerData.connectSetup : null;
    setStripeConnectSetupIssues(Array.isArray(connectSetup?.missingRequirements)
      ? connectSetup.missingRequirements.filter((item: unknown): item is string => typeof item === "string")
      : []);
    setStripeConnectWebhookEndpoints(
      connectSetup?.webhookEndpoints &&
      typeof connectSetup.webhookEndpoints.connectedAccounts === "string" &&
      typeof connectSetup.webhookEndpoints.accountStatusEvents === "string"
        ? connectSetup.webhookEndpoints
        : null
    );
    setBusiness({
      ...overviewData.business, role: overviewData.role, roleName: overviewData.roleName,
      roleSystemKey: overviewData.roleSystemKey, permissions: overviewData.permissions || {}
    });
    setStaff(teamData.staff || []);
    setPendingInvitations(invitationsResponse.ok ? invitationsData.invitations || [] : []);
    setTeamRoles(rolesResponse.ok ? rolesData.roles || [] : []);
    setTeamPermissions(rolesResponse.ok ? rolesData.permissions || [] : []);
    setTeamCapabilities(rolesResponse.ok ? rolesData.capabilities || { canInvite: false, canManageMembers: false, canManageRoles: false, canViewActivity: false } : { canInvite: false, canManageMembers: false, canManageRoles: false, canViewActivity: false });
    setTeamAuditActivity(teamActivityResponse.ok ? teamActivityData.activity || [] : []);
    if (rolesResponse.ok) setStaffRoleId(previous => previous || (rolesData.roles || []).find((role: TeamRole) => role.system_key === "collector" && role.is_assignable)?.id || "");
    setPayments(paymentsResponse.ok ? paymentsData.payments || [] : []);
    setDisputes(disputesResponse.ok ? disputesData.disputes || [] : []);
    setPaymentNotifications(notificationsResponse.ok ? notificationsData.notifications || [] : []);
    setPaymentSummary(paymentsResponse.ok ? paymentsData.summary || { transactionCount: 0, paidCount: 0, grossPence: 0, refundedPence: 0, taxRecordedPence: 0, netPence: 0 } : { transactionCount: 0, paidCount: 0, grossPence: 0, refundedPence: 0, taxRecordedPence: 0, netPence: 0 });
    setPaymentPage(paymentsResponse.ok ? paymentsData.pagination?.page || 1 : 1); setPaymentTotal(paymentsResponse.ok ? paymentsData.pagination?.total || 0 : 0);
    setProducts(operationsResponse.ok ? operationsData.products || [] : []); setPaymentLinks(operationsResponse.ok ? operationsData.paymentLinks || [] : []);
    setInvoices(operationsResponse.ok ? operationsData.invoices || [] : []); setCustomers(operationsResponse.ok ? operationsData.customers || [] : []);
    setLocations(operationsResponse.ok ? operationsData.locations || [] : []); setActivity(operationsResponse.ok ? operationsData.activity || [] : []);
    setProfileName(overviewData.business.name || "");
    setProfileLegalName(overviewData.business.legal_name || "");
    setProfileBusinessType(overviewData.business.business_type || "sole_trader");
    setProfileIndustry(overviewData.business.industry || "");
    setProfileDescription(overviewData.business.business_description || "");
    setWebsiteUrl(overviewData.business.website_url || "");
    setCompanyNumber(overviewData.business.company_number || "");
    const primaryLocation = (overviewData.metrics.locations || []).find((location: { is_default: boolean }) => location.is_default) || overviewData.metrics.locations?.[0];
    setAddressLine1(primaryLocation?.address_line_1 || "");
    setAddressLine2(primaryLocation?.address_line_2 || "");
    setCity(primaryLocation?.city || "");
    setPostcode(primaryLocation?.postcode || "");
    setLogoUrl(overviewData.business.logo_url || "");
    setPrimaryColor(overviewData.business.brand_primary_color || "#405CF5");
    setAccentColor(overviewData.business.brand_accent_color || "#FF805C");
    setSupportEmail(overviewData.business.support_email || "");
    setSupportPhone(overviewData.business.support_phone || "");
  }, [requestHeaders]);

  const refreshBusinesses = useCallback(async (token: string, preferredId?: string) => {
    const response = await fetch("/api/businesses", { headers: requestHeaders(token), cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to load your workspaces.");
    const list: Business[] = data.businesses || [];
    setBusinesses(list);
    if (!preferredId) {
      setBusiness(null);
      setOverview(null);
      router.replace("/business/profile");
      return;
    }
    const selected = list.find(item => item.id === preferredId) || null;
    if (!selected) {
      setBusiness(null);
      setOverview(null);
      router.replace("/business/profile?workspace=unavailable");
      return;
    }
    setBusiness(selected);
    await loadBusiness(token, selected.id);
  }, [loadBusiness, requestHeaders, router]);

  async function startStripeOnboarding() {
    if (!session || !business || !can("provider.manage")) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/businesses/provider/connect", {
        method: "POST",
        headers: requestHeaders(session.access_token, business.id)
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not start Stripe onboarding.");
      if (typeof data.url !== "string" || !data.url.startsWith("https://")) {
        throw new Error("Stripe returned an invalid onboarding address.");
      }
      window.location.assign(data.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start Stripe onboarding.");
      setBusy(false);
    }
  }

  async function refreshStripeProviderStatus() {
    if (!session || !business || !can("provider.manage")) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/businesses/provider/refresh", {
        method: "POST",
        headers: requestHeaders(session.access_token, business.id)
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not refresh Stripe status.");
      setProviderStatus(data.provider || null);
      setNotice(data.provider?.connection_status === "active"
        ? "Stripe test account is ready for payment-flow testing."
        : "Stripe status refreshed. Complete any outstanding setup in Stripe.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not refresh Stripe status.");
    } finally { setBusy(false); }
  }

  useEffect(() => {
    if (!session || !business || !can("provider.manage")) return;
    const url = new URL(window.location.href);
    const connectStep = url.searchParams.get("connect");
    if (!connectStep) return;
    url.searchParams.delete("connect");
    window.history.replaceState(window.history.state, "", url);
    if (connectStep === "refresh") void startStripeOnboarding();
    if (connectStep === "return") void refreshStripeProviderStatus();
  }, [session?.access_token, business?.id]);

  useEffect(() => {
    let cancelled = false;
    const auth = getSupabaseBrowserClient();
    const { data: { subscription } } = auth.auth.onAuthStateChange((event, nextSession) => {
      if (cancelled) return;
      setSession(nextSession ? { access_token: nextSession.access_token } : null);
      setAccountEmail(nextSession?.user?.email || "");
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
        const sessionId = readJwtSessionId(data.session.access_token);
        if (!sessionId) throw new Error("Your sign-in session could not be identified. Sign in again.");
        const registrationResponse = await fetch("/api/business/session", {
          method: "POST",
          headers: { Authorization: "Bearer " + data.session.access_token, "Content-Type": "application/json" },
          body: JSON.stringify({ newSignIn: false }),
          cache: "no-store"
        });
        const registrationData = await registrationResponse.json();
        if (!registrationResponse.ok) throw new Error(registrationData.error || "Could not verify this browser session.");
        const remembered = registrationData.rememberDevice === true;
        if (!remembered && !hasActiveTabSession(sessionId)) {
          await fetch("/api/business/session", {
            method: "DELETE",
            headers: { Authorization: "Bearer " + data.session.access_token },
            cache: "no-store"
          }).catch(() => undefined);
          forgetBusinessSession(sessionId);
          await auth.auth.signOut({ scope: "local" });
          router.replace("/business?mode=login&reason=expired");
          return;
        }
        rememberBusinessSession(sessionId, remembered);
        if (cancelled) return;
        setSession({ access_token: data.session.access_token });
        setAccountEmail(data.session.user.email || "");
        const businessId = new URLSearchParams(window.location.search).get("businessId") || "";
        if (!businessId) {
          router.replace("/business/profile");
          return;
        }
        await refreshBusinesses(data.session.access_token, businessId);
      } catch (e) {
        const reason = e instanceof Error ? e.message : "Unable to open the dashboard.";
        if (!cancelled && /expired|revoked|no longer active|sign in again/i.test(reason)) {
          const { data } = await auth.auth.getSession();
          const failedSessionId = data.session ? readJwtSessionId(data.session.access_token) : null;
          if (failedSessionId) forgetBusinessSession(failedSessionId);
          await auth.auth.signOut({ scope: "local" });
          if (!cancelled) router.replace("/business?mode=login&reason=expired");
        } else if (!cancelled) {
          setError(reason);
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
          industry: newBusinessIndustry, businessDescription: newBusinessDescription, supportEmail: newBusinessEmail, supportPhone: newBusinessPhone,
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
    try {
      await loadBusiness(session.access_token, id);
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set("businessId", id);
      window.history.replaceState(window.history.state, "", nextUrl);
    }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to switch business."); }
    finally { setBusy(false); }
  }

  async function inviteStaff(event: FormEvent) {
    event.preventDefault();
    if (!session || !business) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/businesses/invitations", {
        method: "POST",
        headers: { ...requestHeaders(session.access_token, business.id), "Content-Type": "application/json" },
        body: JSON.stringify({ displayName: staffName, email: staffEmail, phone: staffPhone, jobTitle: staffJobTitle, department: staffDepartment, locationId: staffLocationId || null, roleId: staffRoleId })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not send this invitation.");
      setStaffName(""); setStaffEmail(""); setStaffPhone(""); setStaffJobTitle(""); setStaffDepartment(""); setStaffLocationId("");
      await loadBusiness(session.access_token, business.id);
      setNotice(data.delivery === "existing_account_magic_link" ? "Secure sign-in link sent to the existing QuickPay account. Their access activates when they accept." : "Invitation sent. Their QuickPay account and business membership activate after email verification and acceptance.");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not send the invitation."); }
    finally { setBusy(false); }
  }

  async function revokeInvitation(id: string) {
    if (!session || !business) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/businesses/invitations", {
        method: "DELETE",
        headers: { ...requestHeaders(session.access_token, business.id), "Content-Type": "application/json" },
        body: JSON.stringify({ invitationId: id })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not revoke this invitation.");
      await loadBusiness(session.access_token, business.id);
      setNotice("Invitation revoked.");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not revoke this invitation."); }
    finally { setBusy(false); }
  }

  async function resendInvitation(id: string) {
    if (!session || !business) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/businesses/invitations", {
        method: "PATCH", headers: { ...requestHeaders(session.access_token, business.id), "Content-Type": "application/json" },
        body: JSON.stringify({ invitationId: id })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not resend this invitation.");
      await loadBusiness(session.access_token, business.id);
      setNotice("A fresh secure invitation link has been sent.");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not resend this invitation."); }
    finally { setBusy(false); }
  }

  async function changeMemberRole(person: StaffMember, roleId: string) {
    if (!session || !business || !person.membership_id || !roleId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/businesses/team", {
        method: "PATCH", headers: { ...requestHeaders(session.access_token, business.id), "Content-Type": "application/json" },
        body: JSON.stringify({ membershipId: person.membership_id, roleId })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update this member's role.");
      await loadBusiness(session.access_token, business.id);
      setNotice("Role updated. The new permissions apply to the next request.");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not change this role."); }
    finally { setBusy(false); }
  }

  async function saveTeamRole(event: FormEvent) {
    event.preventDefault();
    if (!session || !business || !teamCapabilities.canManageRoles) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const editing = Boolean(roleDraft.id);
      const response = await fetch("/api/businesses/roles", {
        method: editing ? "PATCH" : "POST",
        headers: { ...requestHeaders(session.access_token, business.id), "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editing ? { roleId: roleDraft.id } : {}),
          name: roleDraft.name, description: roleDraft.description, permissionKeys: roleDraft.permissionKeys
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save this role.");
      await loadBusiness(session.access_token, business.id);
      setRoleDraft({ id:"", name:"", description:"", permissionKeys:["overview.view","payments.view"] });
      setNotice(editing ? "Custom role updated." : "Custom role created.");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save this role."); }
    finally { setBusy(false); }
  }

  async function archiveTeamRole(roleId: string) {
    if (!session || !business) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/businesses/roles", {
        method: "DELETE", headers: { ...requestHeaders(session.access_token, business.id), "Content-Type": "application/json" },
        body: JSON.stringify({ roleId })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not archive this role.");
      await loadBusiness(session.access_token, business.id);
      if (roleDraft.id === roleId) setRoleDraft({ id:"", name:"", description:"", permissionKeys:["overview.view","payments.view"] });
      setNotice("Role archived. Historical activity remains available.");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not archive this role."); }
    finally { setBusy(false); }
  }

  async function toggleStaff(person: StaffMember) {
    if (!session || !business) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/businesses/team", {
        method: "PATCH",
        headers: { ...requestHeaders(session.access_token, business.id), "Content-Type": "application/json" },
        body: JSON.stringify({ membershipId: person.membership_id, active: !person.active })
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
      department: person.department || "",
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
          membershipId: staffEditor.membership_id,
          displayName: staffEditForm.displayName,
          phone: staffEditForm.phone,
          jobTitle: staffEditForm.jobTitle,
          department: staffEditForm.department,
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

  async function removeStaffMember(person: StaffMember) {
    if (!session || !business || person.removed_at || !teamCapabilities.canManageMembers) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/businesses/team", {
        method: "PATCH",
        headers: { ...requestHeaders(session.access_token, business.id), "Content-Type": "application/json" },
        body: JSON.stringify({ membershipId: person.membership_id, remove: true })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not remove this staff member.");
      await loadBusiness(session.access_token, business.id);
      setRemovedStaffCandidate(null);
      setNotice("Staff access removed. Historical payment attribution has been retained.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not remove this staff member.");
    } finally { setBusy(false); }
  }

  async function restoreStaffMember(person: StaffMember) {
    if (!session || !business || !person.removed_at || !teamCapabilities.canManageMembers) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/businesses/team", {
        method: "PATCH",
        headers: { ...requestHeaders(session.access_token, business.id), "Content-Type": "application/json" },
        body: JSON.stringify({ membershipId: person.membership_id, restore: true })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not restore this staff member.");
      await loadBusiness(session.access_token, business.id);
      setNotice("Staff access restored. They can sign in with their verified QuickPay account.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not restore this staff member.");
    } finally { setBusy(false); }
  }

  async function reauthenticate(password: string) {
    if (!accountEmail) throw new Error("Your account email could not be found. Sign in again.");
    const auth = getSupabaseBrowserClient();
    const { data, error } = await auth.auth.signInWithPassword({ email: accountEmail, password });
    if (error || !data.session) throw new Error("Password verification failed. Check your password and try again.");
    setSession({ access_token: data.session.access_token });
    setAccountEmail(data.user?.email || accountEmail);
    return data.session.access_token;
  }

  async function deleteBusinessWorkspace(event: FormEvent) {
    event.preventDefault();
    if (!business) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const accessToken = await reauthenticate(businessDeletePassword);
      const response = await fetch("/api/businesses", {
        method: "DELETE",
        headers: { Authorization: "Bearer " + accessToken, "Content-Type": "application/json" },
        body: JSON.stringify({ businessId: business.id, confirmationName: businessDeleteName, confirmationPhrase: businessDeletePhrase })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The business could not be deleted.");
      setBusinessDeleteOpen(false);
      setBusinessDeleteName(""); setBusinessDeletePhrase(""); setBusinessDeletePassword("");
      await refreshBusinesses(accessToken);
      setNotice("Business workspace closed. No financial records were deleted.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "The business could not be deleted.");
    } finally { setBusy(false); }
  }

  async function deleteQuickPayAccount(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      const accessToken = await reauthenticate(accountDeletePassword);
      const response = await fetch("/api/account", {
        method: "DELETE",
        headers: { Authorization: "Bearer " + accessToken, "Content-Type": "application/json" },
        body: JSON.stringify({ confirmationEmail: accountDeleteEmail, confirmationPhrase: accountDeletePhrase })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Your account could not be deleted.");
      setAccountDeleteOpen(false);
      await getSupabaseBrowserClient().auth.signOut();
      router.replace("/business?mode=login");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Your account could not be deleted.");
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
    popup.document.write(`<!doctype html><html><head><title>QuickPay QR — ${safeName}</title><style>body{font-family:Arial,sans-serif;margin:0;padding:48px;text-align:center;color:#142b31}h1{font-size:28px;margin:0 0 8px}p{color:#60716d;margin:0 0 28px}svg{width:340px;height:340px;max-width:80vw}small{display:block;margin-top:26px;color:#7d8a84;letter-spacing:1.5px;font-size:10px}</style></head><body><h1>${safeName}</h1><p>Scan to open this QuickPay payment destination</p>${svgMarkup}<small>QUICKPAY · PAYMENT DESTINATION</small><script>window.onload=()=>window.print()</script></body></html>`);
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
          name: profileName, legalName: profileLegalName, businessType: profileBusinessType, industry: profileIndustry, businessDescription: profileDescription,
          websiteUrl: websiteUrl || null, companyNumber: companyNumber || null,
          addressLine1, addressLine2, city, postcode,
          logoUrl: logoUrl || null, primaryColor, accentColor, supportEmail, supportPhone
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save your business profile.");
      setNotice(data.stripeProfileSync === "pending" ? "Business profile saved. Stripe profile sync is pending; save again after Connect is available to retry." : "Business profile saved and Stripe profile synchronised where connected.");
      await refreshBusinesses(session.access_token, business.id);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save business profile."); }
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
    event.preventDefault();
    const permission = type === "product" ? "products.manage"
      : type === "payment_link" ? "links.manage"
      : type === "invoice" ? "invoices.manage"
      : "locations.manage";
    if (!session || !business || !can(permission)) return;
    setBusy(true);setError("");setNotice("");
    const pence=(v:string)=>Math.round(Number(v)*100);let body:Record<string,unknown>={type};
    if(type==="product")body={type,name:productForm.name,description:productForm.description,category:productForm.category,sku:productForm.sku,pricePence:pence(productForm.price),trackInventory:false,stockQuantity:null};
    if(type==="payment_link")body={type,title:linkForm.title,description:linkForm.description,amountMode:linkForm.amountMode,amountPence:linkForm.amountMode==="fixed"?pence(linkForm.amount):null,minimumAmountPence:linkForm.minimum===""?null:pence(linkForm.minimum),maximumAmountPence:linkForm.maximum===""?null:pence(linkForm.maximum),expiresAt:linkForm.expiresAt?new Date(linkForm.expiresAt+"T23:59:59").toISOString():null,allowTips:linkForm.allowTips};
    if(type==="invoice")body={type,customerName:invoiceForm.customerName,customerEmail:invoiceForm.customerEmail,subtotalPence:pence(invoiceForm.subtotal),taxPence:pence(invoiceForm.tax||"0"),totalPence:pence(invoiceForm.total),dueDate:invoiceForm.dueDate||null};
    if(type==="location")body={type,...locationForm};
    try{await runOperation("POST",body);if(type==="product")setProductForm({name:"",description:"",price:"",category:"",sku:"",stock:""});if(type==="payment_link")setLinkForm({title:"",description:"",amountMode:"fixed",amount:"",minimum:"",maximum:"",expiresAt:"",allowTips:false});if(type==="invoice")setInvoiceForm({customerName:"",customerEmail:"",subtotal:"",tax:"0",total:"",dueDate:""});if(type==="location")setLocationForm({name:"",addressLine1:"",city:"",postcode:"",phone:"",email:""});setNotice(type==="invoice"?"Draft invoice saved. Sending is not active yet.":"Saved successfully.");}
    catch(e){setError(e instanceof Error?e.message:"Could not save this item.");}finally{setBusy(false);}
  }
  async function toggleOperation(type:"product"|"payment_link"|"location",id:string,active:boolean){setBusy(true);setError("");try{await runOperation("PATCH",{type,id,active});setNotice(active?"Item activated.":"Item paused.");}catch(e){setError(e instanceof Error?e.message:"Could not update item.");}finally{setBusy(false);}}
  function downloadReportCsv() {
    if (!reportData) return;
    const rows: (string|number)[][] = [
      ["Section", "Name", "Paid transactions", "Gross GBP", "Refunded GBP", "Tax recorded GBP", "Net GBP"],
      ...reportData.byDay.map(row => ["Daily", row.day, row.paidCount, (row.grossPence/100).toFixed(2), "", "", (row.netPence/100).toFixed(2)]),
      ...reportData.byMember.map(row => ["Team member", row.displayName, row.paidCount, (row.grossPence/100).toFixed(2), (row.refundedPence/100).toFixed(2), "", (row.netPence/100).toFixed(2)]),
      ...reportData.byLocation.map(row => ["Location", row.displayName, row.paidCount, (row.grossPence/100).toFixed(2), "", "", (row.netPence/100).toFixed(2)])
    ];
    const csv = rows.map(row => row.map(value => '"' + String(value ?? "").replace(/"/g, '""') + '"').join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "quickpay-report-" + reportRange + ".csv";
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function createQrCode(qrType: "business" | "member" | "location", membershipId?: string, locationId?: string) {
    if (!session || !business || !can("qr.manage")) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/businesses/qr-codes", {
        method: "POST",
        headers: { ...requestHeaders(session.access_token, business.id), "Content-Type": "application/json" },
        body: JSON.stringify({ qrType, membershipId, locationId })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not create this QR code.");
      const item = data.qrCode as QrCodeRow;
      setQrCodes(current => {
        const next = current.filter(qr => !(qr.qrType === item.qrType &&
          (item.qrType === "business" ? true :
            item.qrType === "member" ? qr.membershipId === item.membershipId : qr.locationId === item.locationId)));
        return [item, ...next];
      });
      if (qrType === "member" && membershipId) {
        setStaff(current => current.map(person => person.membership_id === membershipId
          ? { ...person, qr: { public_token: item.publicToken, active: true } }
          : person));
      }
      setNotice(data.alreadyExists ? "An active QR code already exists for this destination." : "QR code created.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create this QR code.");
    } finally { setBusy(false); }
  }
  async function deactivateQrCode(id: string) {
    if (!session || !business || !can("qr.manage")) return;
    if (!window.confirm("Deactivate this QR code? Anyone using its link will no longer be able to open the payment page.")) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/businesses/qr-codes", {
        method: "PATCH",
        headers: { ...requestHeaders(session.access_token, business.id), "Content-Type": "application/json" },
        body: JSON.stringify({ id, active: false })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not deactivate this QR code.");
      const removed = qrCodes.find(qr => qr.id === id);
      setQrCodes(current => current.map(qr => qr.id === id ? { ...qr, active: false } : qr));
      if (removed?.qrType === "member" && removed.membershipId) {
        setStaff(current => current.map(person => person.membership_id === removed.membershipId
          ? { ...person, qr: person.qr ? { ...person.qr, active: false } : null }
          : person));
      }
      if (qrPreview?.qr?.public_token === removed?.publicToken) setQrPreview(null);
      setNotice("QR code deactivated.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not deactivate this QR code.");
    } finally { setBusy(false); }
  }
  async function setDefaultLocation(id:string){setBusy(true);setError("");try{await runOperation("PATCH",{type:"location",id,makeDefault:true});setNotice("Default location updated.");}catch(e){setError(e instanceof Error?e.message:"Could not change default location.");}finally{setBusy(false);}}
  function editLocation(location: LocationRow) {
    setEditingLocationId(location.id);
    setLocationEditForm({
      name: location.name, addressLine1: location.address_line_1 || "",
      addressLine2: location.address_line_2 || "", city: location.city || "",
      postcode: location.postcode || "", phone: location.phone || "",
      email: location.email || "", timezone: location.timezone || "Europe/London",
      openingHoursJson: JSON.stringify(location.opening_hours || {}, null, 2)
    });
  }
  async function saveLocationEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingLocationId || !can("locations.manage")) return;
    let openingHours: unknown;
    try {
      openingHours = JSON.parse(locationEditForm.openingHoursJson);
    } catch {
      setError("Opening hours must be valid JSON. Use weekday names and either open/close times or closed: true.");
      return;
    }
    setBusy(true); setError(""); setNotice("");
    try {
      await runOperation("PATCH", {
        type: "location", id: editingLocationId,
        fields: {
          name: locationEditForm.name, addressLine1: locationEditForm.addressLine1,
          addressLine2: locationEditForm.addressLine2, city: locationEditForm.city,
          postcode: locationEditForm.postcode, phone: locationEditForm.phone,
          email: locationEditForm.email, timezone: locationEditForm.timezone,
          openingHours
        }
      });
      setEditingLocationId(null);
      setNotice("Location details and opening hours updated.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update this location.");
    } finally { setBusy(false); }
  }
  async function deleteOperation(type:"product"|"payment_link"|"invoice",id:string){if(!window.confirm("Remove this item? This cannot be undone."))return;setBusy(true);setError("");try{await runOperation("DELETE",{},type,id);setNotice("Item removed.");}catch(e){setError(e instanceof Error?e.message:"Could not remove item.");}finally{setBusy(false);}}
  function changePaymentPage(nextPage:number) {
    if (nextPage < 1 || nextPage > Math.ceil(paymentTotal / 100)) return;
    setPaymentPage(nextPage);
  }
  async function signOut() {
    const auth = getSupabaseBrowserClient();
    try {
      const { data } = await auth.auth.getSession();
      const currentToken = data.session?.access_token;
      const sessionId = currentToken ? readJwtSessionId(currentToken) : null;
      if (currentToken) {
        await fetch("/api/business/session", {
          method: "DELETE",
          headers: { Authorization: "Bearer " + currentToken },
          cache: "no-store"
        });
      }
      if (sessionId) forgetBusinessSession(sessionId);
    } finally {
      await auth.auth.signOut({ scope: "local" });
      router.replace("/business?mode=login");
    }
  }

  function refundPayment(payment: PaymentRow) {
    if (!session || !business || !can("payments.refund") || !providerStatus || providerStatus.connection_status !== "active") return;
    if (payment.refundablePence <= 0 || payment.refundPending) return;
    setError("");
    setRefundDraft({ payment, amount: (payment.refundablePence / 100).toFixed(2) });
  }

  async function submitRefund(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session || !business || !refundDraft || busy) return;
    const amountPence = Math.round(Number(refundDraft.amount) * 100);
    if (!Number.isSafeInteger(amountPence) || amountPence < 1 || amountPence > refundDraft.payment.refundablePence) {
      setError("Enter a refund amount between £0.01 and the remaining refundable balance.");
      return;
    }
    if (!window.confirm(`Send a test-mode refund of ${currency(amountPence)} to the original payment method?`)) return;

    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/businesses/payments/${encodeURIComponent(refundDraft.payment.id)}/refund`, {
        method: "POST",
        headers: {
          ...requestHeaders(session.access_token, business.id),
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID()
        },
        body: JSON.stringify({ amountPence })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not start the refund.");
      setNotice(`Refund request sent to Stripe (${currency(Number(data.amountPence || amountPence))}). The balance stays reserved until Stripe confirms the final status.`);
      setRefundDraft(null);
      await loadPayments(paymentPage);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not start the refund.");
    } finally {
      setBusy(false);
    }
  }

  async function openPaymentDetails(paymentId: string) {
    if (!session || !business) return;
    setPaymentDetailLoading(true);
    setPaymentDetails(null);
    try {
      const response = await fetch(`/api/businesses/payments/${encodeURIComponent(paymentId)}`, {
        headers: requestHeaders(session.access_token, business.id),
        cache: "no-store"
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to open payment details.");
      setPaymentDetails(data as PaymentDetails);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to open payment details.");
    } finally {
      setPaymentDetailLoading(false);
    }
  }

  async function markPaymentNotificationRead(notificationId: string) {
    if (!session || !business) return;
    setPaymentNotificationsLoading(true);
    try {
      const response = await fetch("/api/businesses/payment-notifications", {
        method: "PATCH",
        headers: {
          ...requestHeaders(session.access_token, business.id),
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ id: notificationId })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to update payment alert.");
      setPaymentNotifications(current => current.map(item =>
        item.id === notificationId ? { ...item, readAt: new Date().toISOString() } : item
      ));
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to update payment alert.");
    } finally {
      setPaymentNotificationsLoading(false);
    }
  }


  useEffect(() => {
    if (!session || !business) return;
    let cancelled = false;
    const refreshAlerts = async () => {
      try {
        const response = await fetch("/api/businesses/payment-notifications", {
          headers: requestHeaders(session.access_token, business.id),
          cache: "no-store"
        });
        if (!response.ok) return;
        const data = await response.json();
        if (!cancelled) setPaymentNotifications(data.notifications || []);
      } catch {
        // A temporary dashboard network error should not clear the last known alerts.
      }
    };
    void refreshAlerts();
    const timer = window.setInterval(() => { void refreshAlerts(); }, 45_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [session?.access_token, business?.id, requestHeaders]);

  useEffect(() => {
    if (!notificationsOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && notificationsRef.current && !notificationsRef.current.contains(event.target)) {
        setNotificationsOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setNotificationsOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [notificationsOpen]);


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
  // Filtering and pagination are applied on the server so the results cover the full ledger.
  const filteredPayments = payments;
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
    return staff.filter(person => {
      const status = person.removed_at ? "removed" : person.active ? "active" : "paused";
      const matchesStatus = staffStatusFilter === "all" || status === staffStatusFilter;
      const matchesQuery = !query || `${person.display_name} ${person.username || ""} ${person.email || ""} ${person.job_title || ""} ${person.location_name || ""}`.toLowerCase().includes(query);
      return matchesStatus && matchesQuery;
    });
  }, [staff, staffSearch, staffStatusFilter]);
  const primaryLocation = overview?.metrics.locations.find(location => location.is_default) || overview?.metrics.locations[0] || null;
  const setupChecks = [
    { label: "Business details", done: Boolean(business?.legal_name && business?.business_type && business?.industry) },
    { label: "Customer contact", done: Boolean(supportEmail || business?.support_email) },
    { label: "Payment destination", done: Boolean(provider?.connection_status === "active" && provider?.charges_enabled) },
    { label: "First menu item", done: products.some(item => item.active) }
  ];
  const setupPercent = Math.round(setupChecks.filter(item => item.done).length / setupChecks.length * 100);
  const can = useCallback((permission: string) =>
    business?.role === "owner" || business?.roleSystemKey === "owner" || business?.permissions?.[permission] === true,
    [business?.role, business?.roleSystemKey, business?.permissions]
  );
  const isManager = !can("operations.manage");
  const isOwner = business?.role === "owner" || business?.roleSystemKey === "owner";
  const visibleNavGroups = navGroups
    .map(group => ({ ...group, items: group.items.filter(item => {
      const required = tabPermissions[item.id];
      return !required || can(required);
    }) }))
    .filter(group => group.items.length > 0);
  const visibleTabs = visibleNavGroups.flatMap(group => group.items);

  useEffect(() => {
    if (tab !== "reports" || !session?.access_token || !business?.id || !can("reports.view")) return;
    let cancelled = false;
    setReportLoading(true);
    const loadReport = async () => {
      try {
        const response = await fetch("/api/businesses/reports?range=" + reportRange, {
          headers: requestHeaders(session.access_token, business.id),
          cache: "no-store"
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Unable to load business reports.");
        if (!cancelled) setReportData(data.report as BusinessReportData);
      } catch (e) {
        if (!cancelled) {
          setReportData(null);
          setError(e instanceof Error ? e.message : "Unable to load business reports.");
        }
      } finally {
        if (!cancelled) setReportLoading(false);
      }
    };
    void loadReport();
    return () => { cancelled = true; };
  }, [tab, reportRange, session?.access_token, business?.id, can, requestHeaders]);

  useEffect(() => {
    if (!session?.access_token || !business?.id || !can("qr.view")) {
      setQrAnalytics(null);
      setQrCodes([]);
      return;
    }
    let cancelled = false;
    const headers = requestHeaders(session.access_token, business.id);
    const loadQrResources = async () => {
      try {
        const [analyticsResponse, qrResponse] = await Promise.all([
          fetch("/api/businesses/qr-analytics", { headers, cache: "no-store" }),
          fetch("/api/businesses/qr-codes", { headers, cache: "no-store" })
        ]);
        const [analytics, qrData] = await Promise.all([analyticsResponse.json(), qrResponse.json()]);
        if (cancelled) return;
        setQrAnalytics(analyticsResponse.ok ? analytics : null);
        setQrCodes(qrResponse.ok && Array.isArray(qrData.qrCodes) ? qrData.qrCodes : []);
      } catch {
        if (!cancelled) { setQrAnalytics(null); setQrCodes([]); }
      }
    };
    void loadQrResources();
    return () => { cancelled = true; };
  }, [session?.access_token, business?.id, can, requestHeaders]);

  useEffect(() => {
    if (!business) return;
    const required = tabPermissions[tab];
    if (required && !can(required)) {
      setTab("overview");
      const url = new URL(window.location.href);
      url.searchParams.delete("view");
      window.history.replaceState(window.history.state, "", url);
    }
  }, [business?.id, tab, can]);

  if (loading) return <main className="qp-dashboard-loading"><div className="qp-spinner"/><span>Opening your business workspace…</span></main>;

  return (
    <main className="qpn-workspace">

      <header className="qpn-topbar">
        <div className="qpn-topbar-leading">
          <button type="button" className="qpn-mobile-toggle" onClick={()=>setSidebarOpen(value=>!value)} aria-label={sidebarOpen ? "Close workspace navigation" : "Open workspace navigation"} aria-expanded={sidebarOpen}>
            <Menu size={19}/>
          </button>
          <div className="qpn-topbar-title">
            <span>BUSINESS WORKSPACE <i/> {business?.name || "Your business"}</span>
            <strong>{visibleTabs.find(item=>item.id===tab)?.label || "Overview"}</strong>
          </div>
        </div>
        <div className="qpn-header-actions">
          {businesses.length>1 && <label className="qpn-business-select"><span>Business</span><select value={business?.id || ""} onChange={e=>void changeBusiness(e.target.value)}>{businesses.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select><ChevronDown size={14}/></label>}
          <span className="qpn-environment-badge"><i/> TEST ENVIRONMENT</span>
          <div className="qpn-notification-wrap" ref={notificationsRef}>
            <button
              type="button"
              className={`qpn-notification-button ${notificationsOpen ? "is-open" : ""}`}
              onClick={()=>setNotificationsOpen(value=>!value)}
              aria-label={`Payment alerts, ${paymentNotifications.filter(item=>!item.readAt).length} unread`}
              aria-expanded={notificationsOpen}
              aria-haspopup="dialog"
            >
              <Bell size={17}/>
              {paymentNotifications.some(item=>!item.readAt) && <span className="qpn-notification-count">{paymentNotifications.filter(item=>!item.readAt).length>99?"99+":paymentNotifications.filter(item=>!item.readAt).length}</span>}
            </button>
            {notificationsOpen && <section className="qpn-notification-popover" role="dialog" aria-label="Payment alerts">
              <div className="qpn-notification-popover-head">
                <div><strong>Payment alerts</strong><small>Updates from this business</small></div>
                <span>{paymentNotifications.filter(item=>!item.readAt).length} unread</span>
              </div>
              <div className="qpn-notification-list">
                {paymentNotifications.length ? paymentNotifications.slice(0,5).map(item=><article className={`qpn-notification-item severity-${item.severity} ${item.readAt?"is-read":""}`} key={item.id}>
                  <span className="qpn-notification-indicator"/>
                  <div><strong>{item.title}</strong><p>{item.message}</p><small>{item.category} · {new Date(item.createdAt).toLocaleString("en-GB",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}</small></div>
                  {!item.readAt && <button type="button" onClick={()=>void markPaymentNotificationRead(item.id)} disabled={paymentNotificationsLoading} aria-label={`Mark ${item.title} as read`}><Check size={14}/></button>}
                </article>) : <div className="qpn-notification-empty"><Bell size={20}/><strong>You’re all caught up</strong><span>New disputes, refunds and payout updates will appear here.</span></div>}
              </div>
              <div className="qpn-notification-popover-foot">
                <button type="button" onClick={()=>navigateTab("disputes")}>Open payment alerts <ArrowUpRight size={14}/></button>
              </div>
            </section>}
          </div>
          <button type="button" className="qpn-search-button" onClick={() => setCommandOpen(true)} aria-label="Search workspace sections">
            <Search size={16}/><span>Search</span><kbd>Ctrl K</kbd>
          </button>
          <a className="qpn-profile-link" href="/business/home" data-qp-transition>All projects <ArrowUpRight size={13}/></a>
          <a className="qpn-profile-link" href="/business/profile" data-qp-transition>My profile <ArrowUpRight size={13}/></a>
          <div className="qpn-user-pill">
            <span className="qpn-user-avatar">{(accountEmail || business?.name || "Q").trim().slice(0,1).toUpperCase()}</span>
            <span className="qpn-user-copy"><strong>{business?.roleName || business?.role || "owner"}</strong><small>{accountEmail || "QuickPay account"}</small></span>
          </div>
          <button type="button" className="qpn-signout-button" onClick={signOut} aria-label="Sign out"><LogOut size={16}/><span>Sign out</span></button>
        </div>
      </header>

      {sidebarOpen && <button type="button" className="qpn-sidebar-backdrop" aria-label="Close workspace navigation" onClick={()=>setSidebarOpen(false)}/>}

      <nav className={`qpn-navigation ${sidebarOpen ? "is-open" : ""}`} aria-label="Business workspace navigation">
        <div className="qpn-navigation-inner">
          <div className="qpn-sidebar-brand">
            <QuickPayBrand href="/business/dashboard?view=overview" className="qpn-brand-lockup"/>
            <span>MERCHANT WORKSPACE</span>
          </div>

          <div className="qpn-sidebar-business">
            <span className="qpn-sidebar-business-mark">
              {business?.logo_url ? <img src={business.logo_url} alt=""/> : <QuickPayIcon name="workspace" placement="business-dashboard.workspace-brand" fallback="PanelsTopLeft" size={20}/>}
            </span>
            <div>
              <small>ACTIVE BUSINESS</small>
              <strong>{business?.name || "Loading workspace"}</strong>
              <span>{business?.roleName || business?.role || "Business access"}</span>
            </div>
          </div>

          <div className="qpn-nav-items">
            {visibleNavGroups.map(group=><section className="qpn-sidebar-group" key={group.label}>
              <span className="qpn-sidebar-section-label">{group.label}</span>
              {group.items.map(item=><button type="button" key={item.id} className={`qpn-nav-link ${tab===item.id ? "is-active" : ""}`} aria-current={tab===item.id ? "page" : undefined} onClick={()=>navigateTab(item.id)}>
                <QuickPayIcon name="dashboard-nav" placement={"dashboard-nav."+item.id} fallback={iconFallbacks[item.id]} size={17}/><span>{item.label}</span>{tab===item.id && <i className="qpn-nav-active-mark"/>}
              </button>)}
            </section>)}
          </div>

          <div className="qpn-navigation-meta">
            <a className="qpn-sidebar-footer-link" href="/business/profile" data-qp-transition><UserRound size={16}/><span>Personal account</span><ArrowUpRight size={13}/></a>
            <a className="qpn-sidebar-footer-link" href="/help"><CircleHelp size={16}/><span>Help centre</span><ArrowUpRight size={13}/></a>
            {accountEmail.trim().toLowerCase()==="elzubirkuk@gmail.com" && <a className="qpn-dev-link" href="/developer"><ShieldCheck size={15}/> Website editor</a>}
            <div className="qpn-sidebar-version">QUICKPAY · BUSINESS WORKSPACE</div>
          </div>
        </div>
      </nav>

      <section className="qp-dashboard-main qpn-main">
        <div className="qp-dashboard-content" key={tab}>
          {error && <div className="qp-alert qp-alert-error">{error}<button onClick={()=>setError("")}><X size={15}/></button></div>}
          {notice && <div className="qp-alert qp-alert-success">{notice}<button onClick={()=>setNotice("")}><X size={15}/></button></div>}

          {!business ? (
            <section className="qp-create-workspace qp-onboarding-workspace">
                <div className="qp-onboarding-heading">
                  <span className="qp-section-icon"><QuickPayIcon name="workspace" placement="business-dashboard.workspace-section" fallback="PanelsTopLeft" size={24}/></span>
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
                      <label className="qp-field-wide">Business description <b>Required</b><textarea value={newBusinessDescription} onChange={e=>setNewBusinessDescription(e.target.value)} required minLength={20} maxLength={500} rows={4} placeholder="Describe what your business sells or the services it provides. Be specific and accurate."/></label>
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
                <div><h1>{tabs.find(item=>item.id===tab)?.label}</h1><p>{({overview:"Business at a glance.",tutorials:"Quick guides to common tasks.",payments:"Search and review payments.",disputes:"Review disputes and deadlines.",tap:"Contactless payments on mobile.",payouts:"Provider settlement activity.",links:"Create and manage payment links.",invoices:"Create and track invoices.",customers:"Customer payment history.",products:"Manage your catalogue.",team:"Manage staff and access.",qr:"Staff QR codes.",locations:"Manage business locations.",reports:"Payment performance.",activity:"Recent workspace changes.",settings:"Business profile and Stripe connection.",account:"Login and security."} as Record<TabId,string>)[tab]}</p></div>
                <div className={"qp-status-chip "+(business.status==="active"?"ready":"setup")}><QuickPayIcon name="workspace" placement="business-dashboard.workspace-status" fallback="PanelsTopLeft" size={15}/>{business.status==="active"?"Active workspace":"Setup in progress"}</div>
              </div>

              {tab==="overview" && <div className="qph-home">
                <div className="qph-dashboard-customise">
                  <div><span>YOUR WORKSPACE</span><strong>Make this overview yours</strong><small>Your layout is saved in this browser for this business.</small></div>
                  <button type="button" className="qph-customise-trigger" aria-expanded={dashboardCustomisationOpen} onClick={()=>setDashboardCustomisationOpen(open=>!open)}><Settings2 size={15}/>{dashboardCustomisationOpen?"Close customisation":"Customise dashboard"}</button>
                </div>
                {dashboardCustomisationOpen && <section className="qph-customise-panel" aria-label="Customise dashboard widgets">
                  <div className="qph-customise-panel-heading"><div><strong>Dashboard layout</strong><p>Show, hide or reorder the sections in your overview.</p></div><button type="button" onClick={()=>saveDashboardLayout(defaultDashboardWidgets,{welcome:true,shortcuts:true,metrics:true,performance:true,activity:true})}>Reset layout</button></div>
                  <div className="qph-customise-options">{dashboardWidgetOrder.map((key,index)=><div className="qph-customise-option" key={key}>
                    <label><input type="checkbox" checked={dashboardWidgetVisibility[key]} onChange={event=>saveDashboardLayout(dashboardWidgetOrder,{...dashboardWidgetVisibility,[key]:event.target.checked})}/><span><strong>{dashboardWidgetLabels[key]}</strong><small>{dashboardWidgetVisibility[key]?"Visible on overview":"Hidden from overview"}</small></span></label>
                    <div><button type="button" aria-label={`Move ${dashboardWidgetLabels[key]} up`} disabled={index===0} onClick={()=>moveDashboardWidget(key,-1)}>↑</button><button type="button" aria-label={`Move ${dashboardWidgetLabels[key]} down`} disabled={index===dashboardWidgetOrder.length-1} onClick={()=>moveDashboardWidget(key,1)}>↓</button></div>
                  </div>)}</div>
                </section>}
                {dashboardWidgetVisibility.welcome && <section className="qph-welcome" style={{order:dashboardWidgetOrder.indexOf("welcome")}}>
                  <div className="qph-welcome-copy">
                    <h2>{business.name}</h2>
                    <p>Business overview</p>
                    <div className="qph-welcome-actions">
                      <button className="qph-primary-action" type="button" onClick={()=>navigateTab("payments")}><Receipt size={16}/> View transactions</button>
                      {can("products.manage") && <button className="qph-secondary-action" type="button" onClick={()=>navigateTab("products")}><Package size={15}/> Manage menu</button>}
                    </div>
                  </div>
                </section>}

                {dashboardWidgetVisibility.shortcuts && <section className="qpx-quick-actions" aria-label="Workspace shortcuts" style={{order:dashboardWidgetOrder.indexOf("shortcuts")}}>
                  <div className="qpx-quick-actions-heading"><div><h3>Quick actions</h3><p>Start collecting, share a menu or review a payment.</p></div></div>
                  <div className="qpx-action-grid">
                    <button type="button" onClick={()=>navigateTab("links")}><span className="qpx-action-icon"><Link2 size={18}/></span><span><strong>Create payment link</strong><small>Share a payment request</small></span><ArrowUpRight size={15}/></button>
                    <button type="button" onClick={()=>navigateTab("qr")}><span className="qpx-action-icon"><QrCode size={18}/></span><span><strong>QR codes</strong><small>Open your payment QR codes</small></span><ArrowUpRight size={15}/></button>
                    <button type="button" onClick={()=>navigateTab("products")}><span className="qpx-action-icon"><Package size={18}/></span><span><strong>Menu & items</strong><small>Prices, descriptions and availability</small></span><ArrowUpRight size={15}/></button>
                    {can("team.view") && <button type="button" onClick={()=>navigateTab("team")}><span className="qpx-action-icon"><Users size={18}/></span><span><strong>Team access</strong><small>People can use their own phones</small></span><ArrowUpRight size={15}/></button>}
                  </div>
                </section>}

                {dashboardWidgetVisibility.metrics && <section className="qph-metrics" aria-label="Business performance" style={{order:dashboardWidgetOrder.indexOf("metrics")}}>
                  <article className="qph-metric qph-metric-featured">
                    <span className="qph-metric-label">NET AFTER REFUNDS</span>
                    <strong>{currency(paymentSummary.netPence)}</strong>
                    <span className="qph-metric-foot">Recorded payment total less refunds</span>
                    <i><Wallet size={20}/></i>
                  </article>
                  <article className="qph-metric">
                    <span className="qph-metric-label">GROSS PROCESSED</span>
                    <strong>{currency(paymentSummary.grossPence)}</strong>
                    <span className="qph-metric-foot">Before recorded refunds</span>
                    <i><Banknote size={18}/></i>
                  </article>
                  <article className="qph-metric">
                    <span className="qph-metric-label">TRANSACTIONS</span>
                    <strong>{paymentSummary.transactionCount.toLocaleString("en-GB")}</strong>
                    <span className="qph-metric-foot">{paymentSummary.paidCount.toLocaleString("en-GB")} paid transactions</span>
                    <i><Receipt size={18}/></i>
                  </article>
                  <article className="qph-metric">
                    <span className="qph-metric-label">ACTIVE QR CODES</span>
                    <strong>{overview?.metrics.activeQrCodes ?? 0}</strong>
                    <span className="qph-metric-foot">Payment destinations available to share</span>
                    <i><QrCode size={18}/></i>
                  </article>
                </section>}

                {dashboardWidgetVisibility.performance && <div className="qph-main-grid" style={{order:dashboardWidgetOrder.indexOf("performance")}}>
                  <section className="qph-card qph-performance">
                    <div className="qph-card-heading">
                      <div><span className="qph-overline">PERFORMANCE</span><h3>Recent payment activity</h3><p>Daily totals within the latest 100 transactions loaded into this workspace.</p></div>
                      <button className="qph-inline-link" type="button" onClick={()=>navigateTab("payments")}>All transactions <ArrowUpRight size={15}/></button>
                    </div>
                    {payments.some(payment=>payment.status==="paid") ? <div className="qph-chart">
                      {activitySeries.map(day=><div className="qph-chart-day" key={day.label}>
                        <span className="qph-chart-value">{day.amount?currency(day.amount):"—"}</span>
                        <div className="qph-chart-bar"><i style={{height:`${day.amount?Math.max(5,day.amount/activityMax*100):2}%`}}/></div>
                        <b>{day.label}</b>
                      </div>)}
                    </div> : <div className="qph-chart-empty"><span><CreditCard size={21}/></span><strong>No payments recorded yet</strong><p>When the payment provider is connected and a live transaction is confirmed, sales activity will appear here.</p></div>}
                  </section>

                  <section className="qph-card qph-readiness">
                    <div className="qph-card-heading">
                      <div><span className="qph-overline">GET READY</span><h3>Business checklist</h3><p>Four practical steps to get your workspace organised.</p></div>
                      <strong className="qph-progress-number">{setupPercent}%</strong>
                    </div>
                    <div className="qph-progress"><span style={{width:`${setupPercent}%`}}/></div>
                    <div className="qph-checklist">
                      {setupChecks.map(item=><div className={item.done?"is-complete":""} key={item.label}>
                        <span>{item.done?<Check size={13}/>:<CircleHelp size={13}/>}</span><strong>{item.label}</strong><small>{item.done?"Complete":"To do"}</small>
                      </div>)}
                      <div className={provider?.connection_status==="active"&&provider.charges_enabled?"is-complete":""}>
                        <span>{provider?.connection_status==="active"&&provider.charges_enabled?<Check size={13}/>:<CreditCard size={13}/>}</span>
                        <strong>Connect payment provider</strong><small>{provider?.connection_status==="active"&&provider.charges_enabled?"Complete":"Pending"}</small>
                      </div>
                    </div>
                    <button className="qph-inline-link" type="button" onClick={()=>navigateTab("settings")}>Review business details <ArrowUpRight size={15}/></button>
                  </section>
                </div>}

                {dashboardWidgetVisibility.activity && <div className="qph-lower-grid" style={{order:dashboardWidgetOrder.indexOf("activity")}}>
                  <section className="qph-card qph-recent">
                    <div className="qph-card-heading">
                      <div><span className="qph-overline">MONEY IN</span><h3>Latest transactions</h3><p>Your latest records, with staff attribution.</p></div>
                      <button className="qph-inline-link" type="button" onClick={()=>navigateTab("payments")}>View ledger <ArrowUpRight size={15}/></button>
                    </div>
                    {recentPayments.length ? <div className="qph-transaction-list">
                      {recentPayments.map(payment=><div className="qph-transaction-row" key={payment.id}>
                        <span className="qph-transaction-icon"><Receipt size={17}/></span>
                        <div className="qph-transaction-detail"><strong>{payment.reference||"Service payment"}</strong><small>{payment.staffName} · {payment.customerEmail||"No receipt email"}{payment.tipPence>0? " · Tip "+currency(payment.tipPence):""}</small></div>
                        <strong className="qph-transaction-amount">{currency(payment.totalAmountPence)}</strong>
                        <span className={`qph-transaction-state ${payment.status==="paid"?"paid":payment.status==="partially_refunded"||payment.status==="refunded"?"refunded":"pending"}`}>{payment.status.replace("_"," ")}</span>
                      </div>)}
                    </div> : <div className="qph-inline-empty"><strong>Nothing here yet</strong><span>Confirmed transactions will appear here after payment activation.</span></div>}
                  </section>

                  <section className="qph-card qph-operations">
                    <div className="qph-card-heading"><div><span className="qph-overline">WORKSPACE PULSE</span><h3>Recent changes</h3><p>Latest activity recorded by this workspace.</p></div><button className="qph-inline-link" type="button" onClick={()=>navigateTab("activity")}>Full activity <ArrowUpRight size={15}/></button></div>
                    {activity.length ? <div className="qph-activity-list">{activity.slice(0,6).map(item=><div key={item.id}><span><Activity size={14}/></span><div><strong>{item.action.replace(/\./g," ")}</strong><small>{item.target_type} · {new Date(item.created_at).toLocaleString("en-GB",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}</small></div></div>)}</div> : <div className="qph-inline-empty"><strong>No activity recorded yet</strong><span>Changes to your workspace will be listed here.</span></div>}
                  </section>
                </div>}
              </div>}

              {tab==="tutorials" && <section className="qpt-guides">
                <div className="qpt-hero">
                  <div><span className="qpt-eyebrow">QUICKPAY LEARNING CENTRE</span><h2>Get comfortable with your workspace.</h2><p>Short, practical guides for the everyday tasks that keep your business organised. Work through them in any order.</p></div>
                  <div className="qpt-progress"><strong>{completedGuides.length}<small>/ 6</small></strong><span>Guides completed</span><div className="qpt-progress-track"><i style={{width:(Math.min(100,completedGuides.length/6*100))+"%"}}/></div></div>
                </div>
                <div className="qpt-section-heading"><div><h3>Start here</h3><p>Learn the essentials, one step at a time.</p></div><span>{Math.round(completedGuides.length/6*100)}% complete</span></div>
                <div className="qpt-guide-grid">
                  {[
                    {id:"business-profile",number:"01",title:"Set up your business",time:"3 min",tag:"Getting started",summary:"Make sure your business profile and workspace details are complete.",steps:["Open Business settings and check your public business name and contact details.","Add a clear business description and website, if you have one.","Review your business address and save any changes.","Keep payment-provider onboarding in the provider's secure flow. QuickPay does not ask you to enter card or bank details here."],next:"settings"},
                    {id:"payment-links",number:"02",title:"Create a payment link",time:"2 min",tag:"Collect payments",summary:"Prepare a reusable payment request that you can share with a customer.",steps:["Open Payment links from the Collect section.","Choose a clear title and the amount type available to your workspace.","Review the details before creating the link.","Copy and share the link. A saved link is not proof that a payment has been collected."],next:"links"},
                    {id:"qr-codes",number:"03",title:"Understand your QR codes",time:"2 min",tag:"Collect payments",summary:"Find staff QR destinations and learn how to share or print them.",steps:["Open QR codes to see the staff QR destinations available to your business.","Select a staff member to preview their QR code.","Copy the destination or download the QR in a supported format.","Test the destination yourself before displaying it to customers. Payment availability depends on provider approval."],next:"qr"},
                    {id:"transactions",number:"04",title:"Review transactions",time:"3 min",tag:"Daily operations",summary:"Find a payment record and understand its status.",steps:["Open Transactions to view recorded payment records.","Use search and the available filters to narrow the list.","Open a record to review its amount, status and available details.","Export the records when you need a working copy. QuickPay only displays data returned by its records and provider."],next:"payments"},
                    {id:"team-access",number:"05",title:"Organise your team",time:"3 min",tag:"People",summary:"Keep staff details, access and locations tidy.",steps:["Open Team access to review the staff directory.","Add staff with the details needed for their workspace access.","Assign a location where appropriate and keep job titles up to date.","Pause or remove access when someone no longer needs it. Each team member signs in with their own verified QuickPay account; never share passwords or sign-in links."],next:"team"},
                    {id:"reports-activity",number:"06",title:"Use reports and activity",time:"2 min",tag:"Understand your business",summary:"Know where to look for summaries and a record of workspace changes.",steps:["Open Reports for the available transaction-based business summary.","Open Activity to review supported workspace changes.","Check the date and scope of any exported data before using it.","Treat provider dashboards as the source of truth for provider balances, payouts and account requirements."],next:"reports"}
                  ].map(guide=><article className={"qpt-guide-card "+(expandedGuide===guide.id?"is-expanded":"")} key={guide.id}>
                    <button className="qpt-guide-trigger" type="button" aria-expanded={expandedGuide===guide.id} onClick={()=>setExpandedGuide(expandedGuide===guide.id?"":guide.id)}>
                      <span className="qpt-guide-number">{guide.number}</span><span className="qpt-guide-copy"><small>{guide.tag} · {guide.time}</small><strong>{guide.title}</strong><em>{guide.summary}</em></span><span className={"qpt-guide-check "+(completedGuides.includes(guide.id)?"is-done":"")}>{completedGuides.includes(guide.id)?<Check size={16}/>:<ChevronDown size={17}/>}</span>
                    </button>
                    {expandedGuide===guide.id&&<div className="qpt-guide-detail"><ol>{guide.steps.map((step,index)=><li key={index}><span>{index+1}</span><p>{step}</p></li>)}</ol><div className="qpt-guide-actions"><button type="button" className="qpt-guide-link" onClick={()=>navigateTab(guide.next as TabId)}>Open this section <ArrowUpRight size={14}/></button><button type="button" className={completedGuides.includes(guide.id)?"qpt-complete-button is-done":"qpt-complete-button"} onClick={()=>setCompletedGuides(current=>{const next=current.includes(guide.id)?current.filter(id=>id!==guide.id):[...current,guide.id];window.localStorage.setItem("quickpay-guide-progress",JSON.stringify(next));return next;})}>{completedGuides.includes(guide.id)?"Completed":"Mark as complete"} <Check size={14}/></button></div></div>}
                  </article>)}
                </div>
                <div className="qpt-help-note"><CircleHelp size={19}/><div><strong>Need more help?</strong><p>These guides explain the current QuickPay workspace. Some tools are still being developed, and a visible draft or setup screen does not mean payment processing is active.</p></div><button type="button" onClick={()=>navigateTab("activity")}>View activity <ArrowUpRight size={14}/></button></div>
              </section>}

              {tab==="tap" && <section className="qp-tap-page">
                <div className="qp-tap-hero">
                  <div className="qp-tap-copy">
                    <span className="qp-tap-status"><i/> IN DEVELOPMENT</span>
                    <h2>Contactless payments,<br/><em>from your phone.</em></h2>
                    <p>Tap to Pay is a planned QuickPay mobile-app feature. It will let an eligible business take contactless payments on a compatible phone, without a separate card reader.</p>
                    <div className="qp-tap-accepts">
                      <span><CreditCard size={16}/> Contactless cards</span>
                      <span><Wallet size={16}/> Digital wallets</span>
                    </div>
                    <div className="qp-tap-actions">
                      <button className="qp-primary-button" type="button" onClick={()=>navigateTab("settings")}>Review business details <ArrowUpRight size={15}/></button>
                      <a className="qp-secondary-button" href="https://stripe.com/gb/terminal/tap-to-pay" target="_blank" rel="noreferrer">How Tap to Pay works <ArrowUpRight size={15}/></a>
                    </div>
                  </div>
                  <div className="qp-tap-phone-stage" aria-label="Illustration of a phone accepting a contactless payment">
                    <div className="qp-tap-rings"><i/><i/><i/></div>
                    <div className="qp-tap-phone">
                      <div className="qp-tap-phone-notch"/>
                      <div className="qp-tap-phone-screen">
                        <div className="qp-tap-phone-brand"><QuickPayBrand compact/></div>
                        <small>PAYMENT AMOUNT</small>
                        <strong>£24.50</strong>
                        <span className="qp-tap-phone-business">{business?.name || "Your business"}</span>
                        <div className="qp-tap-phone-wave"><Smartphone size={33}/></div>
                        <b>Ready for contactless</b>
                        <small className="qp-tap-illustrative">Illustrative preview only</small>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="qp-tap-status-grid">
                  <article>
                    <span className="qp-tap-status-icon"><CreditCard size={19}/></span>
                    <small>PAYMENT PROVIDER</small>
                    <strong>{provider?.charges_enabled ? "Charges enabled" : provider?.connection_status === "pending" ? "Setup pending" : "Not connected"}</strong>
                    <p>{provider?.charges_enabled ? "The provider account permits charges, but Terminal and Tap to Pay still need a separate mobile integration." : "A verified provider account is required before this feature can accept payments."}</p>
                  </article>
                  <article>
                    <span className="qp-tap-status-icon"><Smartphone size={19}/></span>
                    <small>QUICKPAY MOBILE APP</small>
                    <strong>Not integrated yet</strong>
                    <p>The actual tap experience must run inside a native iOS or Android app. This browser dashboard cannot read contactless taps.</p>
                  </article>
                  <article>
                    <span className="qp-tap-status-icon"><ShieldCheck size={19}/></span>
                    <small>DEVICE &amp; SECURITY</small>
                    <strong>Compatibility required</strong>
                    <p>Each phone must meet the payment provider's supported-device and regional requirements.</p>
                  </article>
                </div>

                <div className="qp-panel qp-tap-requirements">
                  <div className="qp-panel-head"><div><h2>What needs to happen before launch</h2><p className="qp-panel-copy">These are the integration steps, not buttons that pretend to activate a payment terminal.</p></div><span className="qp-badge pending">Not available yet</span></div>
                  <div className="qp-tap-step-list">
                    <div><span>01</span><div><strong>Finish the merchant payment foundation</strong><p>Complete provider onboarding, account verification, payment intents, webhooks, refunds and settlement reconciliation.</p></div><b>Required</b></div>
                    <div><span>02</span><div><strong>Build the QuickPay mobile app</strong><p>Add the provider's native Terminal SDK and Tap to Pay support for iOS and Android. The web dashboard remains the place for business setup and reporting.</p></div><b>Required</b></div>
                    <div><span>03</span><div><strong>Connect each device and business location</strong><p>Register the device, confirm eligibility and associate completed in-person payments with the correct business.</p></div><b>Required</b></div>
                  </div>
                  <div className="qp-tap-safety-note"><ShieldCheck size={17}/><p><strong>No payments can be taken from this screen.</strong> This page is a product and setup view only. Live acceptance must wait until the mobile integration and provider approval are complete.</p></div>
                </div>
              </section>}
              {tab==="payouts" && <section className="qp-panel qp-ops-panel">
                <div className="qp-panel-head">
                  <div><span className="qp-eyebrow">SETTLEMENTS</span><h2>Business payouts</h2><p className="qp-panel-copy">Live provider data is fetched from the connected Stripe test account. QuickPay does not hold or estimate merchant funds.</p></div>
                  <div className="qp-payments-actions"><span className="qp-badge pending">{payoutSnapshot?.stale?"Saved data":payoutSnapshot?"Test mode":"Provider status"}</span><button className="qp-secondary-button" type="button" onClick={()=>void refreshPayouts()} disabled={payoutLoading||busy}>{payoutLoading?"Refreshing…":"Refresh payouts"}</button></div>
                </div>
                {!stripeConnectEnabled || !stripeConnectTestOnly ? (
                  <div className="qp-empty-state"><Banknote size={24}/><strong>Stripe test payouts are not enabled</strong><span>Connect remains disabled until the authorised platform representative configures the dedicated test key and webhook destinations.</span></div>
                ) : !providerStatus?.hasConnectedAccount || providerStatus.connection_status!=="active" || !providerStatus.payouts_enabled ? (
                  <div className="qp-empty-state"><Banknote size={24}/><strong>Finish Stripe account verification</strong><span>Payout visibility becomes available when the connected test account has completed onboarding and payouts are active.</span><button className="qp-secondary-button" type="button" onClick={()=>navigateTab("settings")}>Open provider settings</button></div>
                ) : payoutLoading && !payoutSnapshot ? (
                  <div className="qp-empty-state"><Banknote size={24}/><strong>Loading provider balance…</strong></div>
                ) : payoutSnapshot ? <>
                  {payoutSnapshot.stale && <div className="qp-connect-requirements"><Activity size={16}/><span>Stripe could not be refreshed. These are the latest saved payout events; balances are not available from this snapshot.</span></div>}
                  <div className="qp-payment-summary qp-payout-summary">
                    <article><small>Available balance · GBP</small><strong>{payoutSnapshot.balance?currency(payoutSnapshot.balance.available.find(item=>item.currency==="GBP")?.amount||0):"Unavailable"}</strong></article>
                    <article><small>Pending balance · GBP</small><strong>{payoutSnapshot.balance?currency(payoutSnapshot.balance.pending.find(item=>item.currency==="GBP")?.amount||0):"Unavailable"}</strong></article>
                    <article><small>Payouts returned</small><strong>{payoutSnapshot.payouts.length}</strong></article>
                    <article><small>Data refreshed</small><strong>{new Date(payoutSnapshot.refreshedAt).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"})}</strong></article>
                  </div>
                  <div className="qp-panel-head qp-ops-subhead"><div><span className="qp-eyebrow">PAYOUT HISTORY</span><h3>Recent provider payouts</h3><p className="qp-panel-copy">The latest payouts reported by Stripe, including failed attempts.</p></div></div>
                  {payoutSnapshot.payouts.length ? <div className="qp-table-wrap"><table className="qp-payments-table"><thead><tr><th>Created</th><th>Arrival</th><th>Amount</th><th>Method</th><th>Status</th><th>Failure reason</th><th>Items</th></tr></thead><tbody>
                    {payoutSnapshot.payouts.map(payout=><tr key={payout.id}>
                      <td>{payout.createdAt?new Date(payout.createdAt).toLocaleDateString("en-GB"):"—"}</td>
                      <td>{payout.arrivalAt?new Date(payout.arrivalAt).toLocaleDateString("en-GB"):"—"}</td>
                      <td><strong>{payout.currency==="GBP"?currency(payout.amount):new Intl.NumberFormat("en-GB",{style:"currency",currency:payout.currency}).format(payout.amount/100)}</strong></td>
                      <td>{payout.method||payout.type||"—"}</td>
                      <td><span className={"qp-payment-status "+(payout.status==="paid"?"paid":payout.status==="failed"?"pending":"refunded")}>{payout.status.replace("_"," ")}</span></td>
                      <td>{payout.failureCode||"—"}</td>
                      <td>{payout.currency==="GBP" ? <button className="qp-payment-detail-button" type="button" onClick={()=>void openPayoutBreakdown(payout.id)}>View breakdown</button> : "—"}</td>
                    </tr>)}
                  </tbody></table></div> : <div className="qp-empty-state"><Banknote size={23}/><strong>No payout records yet</strong><span>Stripe has not reported any payouts for this connected test account.</span></div>}
                  <p className="qp-ops-report-note">Payout status and balances are supplied by Stripe. Bank settlement timing and availability can differ from the test-mode data shown here.</p>
                </> : (
                  <div className="qp-empty-state"><Banknote size={24}/><strong>Payout information unavailable</strong><span>{payoutError || "Refresh to request the connected account's payout information."}</span></div>
                )}
                {payoutError && payoutSnapshot && <p className="qp-refund-error" role="alert">{payoutError}</p>}
              </section>}
              {tab==="reports" && <section className="qp-panel qp-ops-panel qpr-reports">
                <div className="qp-panel-head">
                  <div><span className="qp-eyebrow">BUSINESS INTELLIGENCE</span><h2>Performance reports</h2>
                    <p className="qp-panel-copy">{reportData ? (reportData.start ? "Confirmed payment activity · "+new Date(reportData.start).toLocaleDateString("en-GB")+" – "+new Date(reportData.end).toLocaleDateString("en-GB") : "Confirmed payment activity") : "Server-side reporting across the full payment ledger."}</p>
                  </div>
                  <div className="qpr-report-toolbar">
                    <select value={reportRange} onChange={e=>setReportRange(e.target.value as typeof reportRange)} aria-label="Reporting period">
                      <option value="7d">Last 7 days</option><option value="30d">Last 30 days</option><option value="90d">Last 90 days</option><option value="365d">Last 12 months</option><option value="all">All recorded history</option>
                    </select>
                    <button className="qp-secondary-button" type="button" onClick={downloadReportCsv} disabled={!reportData || reportLoading}><ArrowDownToLine size={15}/> Export report</button>
                  </div>
                </div>
                {reportLoading && <p className="qp-payment-loading">Calculating report from the complete ledger…</p>}
                {reportData ? <>
                  <p className="qpr-report-scope">{business?.permissions?.["payments.view_all"] || business?.role==="owner" ? "Business-wide performance" : "Your membership's attributed activity"} · {reportData.paidCount.toLocaleString("en-GB")} confirmed payments in this period.</p>
                  <div className="qp-ops-three qpr-report-metrics">
                    <article><small>Gross processed</small><strong>{currency(reportData.grossPence)}</strong><span>Before recorded refunds</span></article>
                    <article><small>Refunded</small><strong>{currency(reportData.refundedPence)}</strong><span>Confirmed refund value</span></article>
                    <article><small>Net after refunds</small><strong>{currency(reportData.netPence)}</strong><span>Gross less refunds</span></article>
                  </div>
                  <div className="qp-ops-three qpr-report-secondary">
                    <article><small>Paid transactions</small><strong>{reportData.paidCount.toLocaleString("en-GB")}</strong><span>Confirmed successful payments</span></article>
                    <article><small>Average net payment</small><strong>{currency(reportData.averagePence)}</strong><span>Net value per payment</span></article>
                    <article><small>Tax recorded</small><strong>{currency(reportData.taxPence)}</strong><span>Tax amounts stored in the ledger</span></article>
                  </div>
                  <div className="qpr-report-grid">
                    <section className="qpr-report-card">
                      <div className="qpr-report-card-head"><div><span className="qp-eyebrow">TREND</span><h3>Daily payment activity</h3></div><span>Net</span></div>
                      {reportData.byDay.length ? (() => {
                        const recent = reportData.byDay.slice(-14);
                        const maximum = Math.max(1, ...recent.map(row=>row.netPence));
                        return <div className="qpr-bars">{recent.map(row=><div className="qpr-bar-row" key={row.day}>
                          <time>{new Date(row.day+"T12:00:00").toLocaleDateString("en-GB",{day:"numeric",month:"short"})}</time>
                          <div className="qpr-bar-track"><span style={{width:Math.max(2,row.netPence/maximum*100)+"%"}}/></div>
                          <strong>{currency(row.netPence)}</strong>
                        </div>)}</div>;
                      })() : <div className="qp-empty-state"><BarChart3 size={22}/><strong>No confirmed payments in this period</strong></div>}
                    </section>
                    <section className="qpr-report-card">
                      <div className="qpr-report-card-head"><div><span className="qp-eyebrow">TEAM PERFORMANCE</span><h3>By team member</h3></div><span>{reportData.byMember.length} members</span></div>
                      {reportData.byMember.length ? <div className="qpr-ranked-list">{reportData.byMember.slice(0,10).map((item,index)=><article key={item.membershipId||"unassigned-"+index}>
                        <div className="qpr-ranked-name"><span>{index+1}</span><div><strong>{item.displayName}</strong><small>{item.paidCount} payments</small></div></div>
                        <strong>{currency(item.netPence)}</strong>
                      </article>)}</div> : <div className="qp-empty-state"><Users size={22}/><strong>No member-attributed payments</strong></div>}
                    </section>
                    <section className="qpr-report-card">
                      <div className="qpr-report-card-head"><div><span className="qp-eyebrow">BRANCH PERFORMANCE</span><h3>By location</h3></div><span>{reportData.byLocation.length} locations</span></div>
                      {reportData.byLocation.length ? <div className="qpr-ranked-list">{reportData.byLocation.slice(0,10).map((item,index)=><article key={item.locationId||"unassigned-"+index}>
                        <div className="qpr-ranked-name"><span>{index+1}</span><div><strong>{item.displayName}</strong><small>{item.paidCount} payments</small></div></div>
                        <strong>{currency(item.netPence)}</strong>
                      </article>)}</div> : <div className="qp-empty-state"><MapPin size={22}/><strong>No location-attributed payments</strong></div>}
                    </section>
                  </div>
                  <p className="qp-ops-report-note">Reports use provider-confirmed ledger entries and include membership/location backfill where the original attribution is available. Provider processing fees, payout fees and bank settlement timing are not included. Scan counts are reported separately and are not treated as completed payments.</p>
                </> : !reportLoading && <div className="qp-empty-state"><BarChart3 size={22}/><strong>Report unavailable</strong><span>Refresh the dashboard or check that the reporting migration is installed.</span></div>}
                <div className="qp-panel-head qp-ops-subhead"><div><span className="qp-eyebrow">BUSINESS ACTIVITY</span><h3>Recent changes</h3></div></div>
                {activity.length?<div className="qp-ops-list">{activity.slice(0,8).map(a=><article className="qp-ops-list-row" key={a.id}><div><strong>{a.action.replace(/\./g," ")}</strong><small>{a.target_type} · {new Date(a.created_at).toLocaleString("en-GB")}</small></div></article>)}</div>:<div className="qp-empty-state"><Activity size={22}/><strong>No recorded activity yet</strong></div>}
              </section>}
              {tab==="customers" && <section className="qp-panel qp-ops-panel"><div className="qp-panel-head"><div><span className="qp-eyebrow">CUSTOMER DIRECTORY</span><h2>Customers</h2><p className="qp-panel-copy">Derived from customer email addresses attached to confirmed payment records.</p></div><span className="qp-badge ready">{customers.length} identified</span></div>{customers.length?<div className="qp-table-wrap"><table className="qp-payments-table"><thead><tr><th>Customer</th><th>Transactions</th><th>Gross paid</th><th>Refunded</th><th>Last payment</th></tr></thead><tbody>{customers.map(c=><tr key={c.customer_email}><td><strong>{c.customer_email}</strong></td><td>{c.transaction_count}</td><td><strong>{currency(c.gross_pence)}</strong></td><td>{currency(c.refunded_pence)}</td><td>{c.last_paid_at?new Date(c.last_paid_at).toLocaleDateString("en-GB"):"—"}</td></tr>)}</tbody></table></div>:<div className="qp-empty-state"><Users size={24}/><strong>No customer records</strong><span>Customers appear after a confirmed payment includes an email address.</span></div>}<p className="qp-ops-report-note">Standalone customer profiles, notes and marketing preferences are not active yet.</p></section>}
              {tab==="qr" && <section className="qp-panel qp-ops-panel">
                <div className="qp-panel-head">
                  <div><span className="qp-eyebrow">QR MANAGEMENT</span><h2>Payment QR codes</h2><p className="qp-panel-copy">Create separate payment destinations for the whole business, each location and individual team members.</p></div>
                  <span className="qp-badge ready">{qrCodes.filter(qr=>qr.active).length} active QR codes</span>
                </div>
                <div className="qp-panel-head qp-ops-subhead"><div><span className="qp-eyebrow">BUSINESS-WIDE</span><h3>Business QR</h3><p className="qp-panel-copy">One code for payments that should not be assigned to a particular branch or team member.</p></div></div>
                {(() => {
                  const code = qrCodes.find(qr=>qr.qrType==="business"&&qr.active);
                  return <article className="qp-ops-card qp-qr-destination-card">
                    <div className="qp-ops-card-top"><span className="qp-ops-icon"><Building2 size={18}/></span><span className={"qp-badge "+(code?"ready":"paused")}>{code?"Active":"Not created"}</span></div>
                    <h3>{business?.name || "Business payment"}</h3><p>Business payment destination</p>
                    <div className="qp-ops-card-actions">
                      {code ? <button className="qp-secondary-button" onClick={()=>setQrPreview({display_name:business?.name||"Business payment",qr:{public_token:code.publicToken,active:true},typeLabel:"BUSINESS PAYMENT QR",description:"Customers can scan this code to pay your business without selecting an individual team member or branch."})}><QrCode size={15}/> Preview QR</button>
                        : can("qr.manage") && <button className="qp-primary-button" disabled={busy} onClick={()=>void createQrCode("business")}>Create business QR <Plus size={15}/></button>}
                      {code && can("qr.manage") && <button className="qp-text-button" disabled={busy} onClick={()=>void deactivateQrCode(code.id)}>Deactivate</button>}
                    </div>
                  </article>;
                })()}
                <div className="qp-panel-head qp-ops-subhead"><div><span className="qp-eyebrow">BRANCH COLLECTION</span><h3>Location QR codes</h3><p className="qp-panel-copy">Attribute each payment to the branch where it was collected. Choose an active location to create its code.</p></div></div>
                {locations.length ? <div className="qp-ops-card-grid">{locations.map(location=>{
                  const code=qrCodes.find(qr=>qr.qrType==="location"&&qr.locationId===location.id&&qr.active);
                  return <article className="qp-ops-card" key={location.id}>
                    <div className="qp-ops-card-top"><span className="qp-ops-icon"><MapPin size={18}/></span><span className={"qp-badge "+(code&&location.active?"ready":"paused")}>{!location.active?"Location paused":code?"QR active":"No QR yet"}</span></div>
                    <h3>{location.name}</h3><p>{[location.address_line_1,location.city,location.postcode].filter(Boolean).join(", ")||"Business location"}</p>
                    <div className="qp-ops-card-actions">
                      {code ? <button className="qp-secondary-button" onClick={()=>setQrPreview({display_name:location.name,qr:{public_token:code.publicToken,active:true},typeLabel:"LOCATION PAYMENT QR",description:"Customers can scan this branch-specific code. Payments are attributed to this location."})}><QrCode size={15}/> Preview QR</button>
                        : can("qr.manage") && location.active && <button className="qp-primary-button" disabled={busy} onClick={()=>void createQrCode("location",undefined,location.id)}>Create location QR <Plus size={15}/></button>}
                      {code && can("qr.manage") && <button className="qp-text-button" disabled={busy} onClick={()=>void deactivateQrCode(code.id)}>Deactivate</button>}
                    </div>
                  </article>;
                })}</div> : <div className="qp-empty-state"><MapPin size={22}/><strong>Add a location first</strong><span>Location QR codes become available after a branch is created.</span><button className="qp-secondary-button" onClick={()=>navigateTab("locations")}>Manage locations</button></div>}
                <div className="qp-panel-head qp-ops-subhead"><div><span className="qp-eyebrow">TEAM COLLECTION</span><h3>Individual QR codes</h3><p className="qp-panel-copy">A separate identity for every business membership. A team member can hold separate QR codes in different businesses.</p></div></div>
                {staff.filter(person=>!person.removed_at).length ? <div className="qp-ops-card-grid">{staff.filter(person=>!person.removed_at).map(person=>{
                  const code=qrCodes.find(qr=>qr.qrType==="member"&&qr.membershipId===person.membership_id&&qr.active);
                  return <article className="qp-ops-card" key={person.membership_id}>
                    <div className="qp-ops-card-top"><span className="qp-avatar">{person.display_name.slice(0,1).toUpperCase()}</span><span className={"qp-badge "+(code&&person.active&&!person.suspended_at?"ready":"paused")}>{code&&person.active&&!person.suspended_at?"Active":"Not active"}</span></div>
                    <h3>{person.display_name}</h3><p>{person.job_title||person.role_name||"Team member"}{person.location_name?" · "+person.location_name:""}</p>
                    <div className="qp-ops-card-actions">
                      {code && person.active && !person.suspended_at
                        ? <button className="qp-secondary-button" onClick={()=>setQrPreview({display_name:person.display_name,qr:{public_token:code.publicToken,active:true},typeLabel:"INDIVIDUAL TEAM QR",description:"This payment destination is assigned to this member's membership in the selected business."})}><QrCode size={15}/> Preview QR</button>
                        : code
                          ? <span className="qp-muted-label">Unavailable while membership access is suspended</span>
                          : can("qr.manage") && person.active && !person.suspended_at
                            ? <button className="qp-primary-button" disabled={busy} onClick={()=>void createQrCode("member",person.membership_id)}>Create member QR <Plus size={15}/></button>
                            : <span className="qp-muted-label">QR unavailable</span>}
                      {code && can("qr.manage") && <button className="qp-text-button" disabled={busy} onClick={()=>void deactivateQrCode(code.id)}>Deactivate</button>}
                    </div>
                  </article>;
                })}</div> : <div className="qp-empty-state"><Users size={22}/><strong>No team members available</strong><span>Invite a team member to create an individual payment QR.</span><button className="qp-secondary-button" onClick={()=>navigateTab("team")}>Open team</button></div>}
                <div className="qp-panel-head qp-ops-subhead"><div><span className="qp-eyebrow">SCAN PERFORMANCE</span><h3>QR scan activity</h3><p className="qp-panel-copy">Counts show recorded QR landing-page visits, not completed payments.</p></div></div>
                <div className="qp-ops-three">
                  <article><small>All-time scans</small><strong>{(qrAnalytics?.allTimeScans||0).toLocaleString("en-GB")}</strong><span>Recorded scan events</span></article>
                  <article><small>Last 7 days</small><strong>{(qrAnalytics?.scans7d||0).toLocaleString("en-GB")}</strong><span>Recent activity</span></article>
                  <article><small>Last 30 days</small><strong>{(qrAnalytics?.scans30d||0).toLocaleString("en-GB")}</strong><span>{qrAnalytics?.capped?"At least this many; detailed rows capped at 10,000":"Recorded activity"}</span></article>
                </div>
                {qrAnalytics?.staff.length ? <div className="qp-ops-list">{qrAnalytics.staff.map(item=><article className="qp-ops-list-row" key={item.staffId}><div><strong>{item.displayName}</strong><small>Last 30 days</small></div><span className="qp-badge ready">{item.scans.toLocaleString("en-GB")} scans</span></article>)}</div> : <div className="qp-empty-state"><QrCode size={22}/><strong>No attributed scans yet</strong><span>Scan activity appears after a customer opens a payment QR.</span></div>}
                {qrAnalytics?.locations?.length ? <div className="qp-ops-list">{qrAnalytics.locations.map(item=><article className="qp-ops-list-row" key={item.locationId}><div><strong>{item.displayName}</strong><small>Location · last 30 days</small></div><span className="qp-badge ready">{item.scans.toLocaleString("en-GB")} scans</span></article>)}</div> : null}
                {qrAnalytics?.payments30d && <p className="qp-ops-report-note">{qrAnalytics.payments30d.count.toLocaleString("en-GB")} confirmed business payments in the last 30 days · net {currency(qrAnalytics.payments30d.netPence)}. This is a business-wide total, not a QR conversion rate.{qrAnalytics.payments30d.sampleCapped ? " Net value uses the most recent 10,000 records." : ""}</p>}
              </section>}
              {tab==="links" && <section className="qp-panel qp-ops-panel"><div className="qp-panel-head"><div><span className="qp-eyebrow">PAYMENT LINKS</span><h2>Reusable payment links</h2><p className="qp-panel-copy">Create fixed-price or customer-choice links. Customers can pay through the business's connected Stripe test account; optional tips are included in the signed payment record.</p></div><span className="qp-badge pending">Test checkout</span></div>{can("links.manage")&&<form className="qp-operation-form" onSubmit={e=>void submitOperation(e,"payment_link")}><label>Title<input required minLength={2} value={linkForm.title} onChange={e=>setLinkForm({...linkForm,title:e.target.value})}/></label><label>Amount type<select value={linkForm.amountMode} onChange={e=>setLinkForm({...linkForm,amountMode:e.target.value})}><option value="fixed">Fixed amount</option><option value="customer_choice">Customer chooses</option></select></label>{linkForm.amountMode==="fixed"?<label>Amount (£)<input required type="number" min="0.50" step="0.01" value={linkForm.amount} onChange={e=>setLinkForm({...linkForm,amount:e.target.value})}/></label>:<><label>Minimum (£)<input type="number" min="0.50" step="0.01" value={linkForm.minimum} onChange={e=>setLinkForm({...linkForm,minimum:e.target.value})}/></label><label>Maximum (£)<input type="number" min="0.50" step="0.01" value={linkForm.maximum} onChange={e=>setLinkForm({...linkForm,maximum:e.target.value})}/></label></>}<label>Expiry date<input type="date" value={linkForm.expiresAt} onChange={e=>setLinkForm({...linkForm,expiresAt:e.target.value})}/></label><label className="qp-check-field"><input type="checkbox" checked={linkForm.allowTips} onChange={e=>setLinkForm({...linkForm,allowTips:e.target.checked})}/> Allow tips</label><label className="qp-field-wide">Description<input value={linkForm.description} onChange={e=>setLinkForm({...linkForm,description:e.target.value})}/></label><button className="qp-primary-button" type="submit" disabled={busy}>Create payment link <ArrowUpRight size={16}/></button></form>}{paymentLinks.length?<div className="qp-ops-list">{paymentLinks.map(link=><article className="qp-ops-list-row" key={link.id}><div><strong>{link.title}</strong><small>{link.amount_mode==="fixed"?currency(link.amount_pence||0):"Customer chooses amount"}</small><code>/link/{link.public_token}</code></div><span className={"qp-badge "+(link.active?"ready":"paused")}>{link.active?"Active link":"Paused"}</span><div className="qp-ops-row-actions"><button className="qp-text-button" onClick={()=>void navigator.clipboard.writeText(window.location.origin+"/link/"+link.public_token)}>Copy</button>{can("links.manage")&&<button className="qp-text-button" onClick={()=>void toggleOperation("payment_link",link.id,!link.active)}>{link.active?"Pause":"Activate"}</button>}{can("links.manage")&&<button className="qp-icon-button" onClick={()=>void deleteOperation("payment_link",link.id)} aria-label="Delete link"><Trash2 size={15}/></button>}</div></article>)}</div>:<div className="qp-empty-state"><Link2 size={24}/><strong>No payment links</strong></div>}</section>}
              {tab==="products" && <section className="qp-panel qp-ops-panel"><div className="qp-panel-head"><div><span className="qp-eyebrow">YOUR CUSTOMER-FACING MENU</span><h2>Menu & items</h2><p className="qp-panel-copy">Save the items people pay for. Restaurants can organise dishes by category, add descriptions and share a public menu QR. This is a payment catalogue, not inventory software.</p></div><span className="qp-badge ready">{products.length} items</span></div>{can("products.manage")&&<form className="qp-operation-form qp-menu-item-form" onSubmit={e=>void submitOperation(e,"product")}><label>Item name<input required minLength={2} value={productForm.name} onChange={e=>setProductForm({...productForm,name:e.target.value})} placeholder="e.g. Margherita pizza"/></label><label>Price (£)<input required type="number" min="0" step="0.01" value={productForm.price} onChange={e=>setProductForm({...productForm,price:e.target.value})} placeholder="12.50"/></label><label>Category<input value={productForm.category} onChange={e=>setProductForm({...productForm,category:e.target.value})} placeholder="e.g. Pizzas, Drinks"/></label><label className="qp-menu-description">Description <span>Optional</span><textarea value={productForm.description} onChange={e=>setProductForm({...productForm,description:e.target.value})} maxLength={500} placeholder="Describe the dish or service, including useful customer information."/></label><button className="qp-primary-button" type="submit" disabled={busy}>Add to menu <Plus size={16}/></button></form>}<div className="qp-menu-share-card"><div><span className="qp-eyebrow">PUBLIC MENU</span><strong>Share your menu with a QR code</strong><p>Customers can scan this to browse your currently available items. Payment checkout from the menu will be enabled only when the business payment provider is ready.</p><a href={"/menu/"+business.slug} target="_blank" rel="noreferrer">Preview public menu <ArrowUpRight size={14}/></a></div><QRCodeSVG value={typeof window!=="undefined"?window.location.origin+"/menu/"+business.slug:"https://quickpay.example/menu/"+business.slug} size={112} level="M" includeMargin/></div>{products.length?<div className="qp-ops-card-grid">{products.map(product=><article className="qp-ops-card" key={product.id}><div className="qp-ops-card-top"><span className="qp-ops-icon"><Package size={18}/></span><span className={"qp-badge "+(product.active?"ready":"paused")}>{product.active?"Available":"Hidden"}</span></div><h3>{product.name}</h3><p>{product.category||"Uncategorised"}</p>{product.description&&<small className="qp-menu-item-description">{product.description}</small>}<strong className="qp-ops-price">{currency(product.price_pence)}</strong><div className="qp-ops-card-actions">{can("products.manage")&&<button className="qp-text-button" onClick={()=>void toggleOperation("product",product.id,!product.active)}>{product.active?"Pause":"Activate"}</button>}{can("products.manage")&&<button className="qp-icon-button" onClick={()=>void deleteOperation("product",product.id)} aria-label="Delete product"><Trash2 size={15}/></button>}</div></article>)}</div>:<div className="qp-empty-state"><Package size={24}/><strong>Catalogue is empty</strong></div>}</section>}
              {tab==="invoices" && <section className="qp-panel qp-ops-panel"><div className="qp-panel-head"><div><span className="qp-eyebrow">INVOICING</span><h2>Invoices</h2><p className="qp-panel-copy">Create draft invoices. PDF generation, sending and payment collection are not enabled.</p></div><span className="qp-badge pending">Drafts only</span></div>{can("invoices.manage")&&<form className="qp-operation-form" onSubmit={e=>void submitOperation(e,"invoice")}><label>Customer name<input required minLength={2} value={invoiceForm.customerName} onChange={e=>setInvoiceForm({...invoiceForm,customerName:e.target.value})}/></label><label>Customer email<input type="email" value={invoiceForm.customerEmail} onChange={e=>setInvoiceForm({...invoiceForm,customerEmail:e.target.value})}/></label><label>Subtotal (£)<input required type="number" min="0" step="0.01" value={invoiceForm.subtotal} onChange={e=>setInvoiceForm({...invoiceForm,subtotal:e.target.value})}/></label><label>Tax (£)<input type="number" min="0" step="0.01" value={invoiceForm.tax} onChange={e=>setInvoiceForm({...invoiceForm,tax:e.target.value})}/></label><label>Total (£)<input required type="number" min="0" step="0.01" value={invoiceForm.total} onChange={e=>setInvoiceForm({...invoiceForm,total:e.target.value})}/></label><label>Due date<input type="date" value={invoiceForm.dueDate} onChange={e=>setInvoiceForm({...invoiceForm,dueDate:e.target.value})}/></label><button className="qp-primary-button" type="submit" disabled={busy}>Save draft <FileText size={16}/></button></form>}{invoices.length?<div className="qp-table-wrap"><table className="qp-payments-table"><thead><tr><th>Invoice</th><th>Customer</th><th>Total</th><th>Due</th><th>Status</th><th>Action</th></tr></thead><tbody>{invoices.map(inv=><tr key={inv.id}><td><strong>{inv.invoice_number}</strong></td><td>{inv.customer_name}<small>{inv.customer_email||"No email"}</small></td><td><strong>{currency(inv.total_amount_pence)}</strong></td><td>{inv.due_date||"—"}</td><td><span className="qp-payment-status pending">{inv.status}</span></td><td>{inv.status==="draft"&&can("invoices.manage")&&<button className="qp-icon-button" onClick={()=>void deleteOperation("invoice",inv.id)} aria-label="Delete draft invoice"><Trash2 size={15}/></button>}</td></tr>)}</tbody></table></div>:<div className="qp-empty-state"><FileText size={24}/><strong>No invoices yet</strong></div>}</section>}
              {tab==="locations" && <section className="qp-panel qp-ops-panel"><div className="qp-panel-head"><div><span className="qp-eyebrow">LOCATION MANAGEMENT</span><h2>Business locations</h2><p className="qp-panel-copy">Manage branches, addresses and default location.</p></div><span className="qp-badge ready">{locations.length} locations</span></div>{can("locations.manage")&&<form className="qp-operation-form" onSubmit={e=>void submitOperation(e,"location")}><label>Location name<input required minLength={2} value={locationForm.name} onChange={e=>setLocationForm({...locationForm,name:e.target.value})}/></label><label>Phone<input type="tel" value={locationForm.phone} onChange={e=>setLocationForm({...locationForm,phone:e.target.value})}/></label><label>Email<input type="email" value={locationForm.email} onChange={e=>setLocationForm({...locationForm,email:e.target.value})}/></label><label>Address<input value={locationForm.addressLine1} onChange={e=>setLocationForm({...locationForm,addressLine1:e.target.value})}/></label><label>City<input value={locationForm.city} onChange={e=>setLocationForm({...locationForm,city:e.target.value})}/></label><label>Postcode<input value={locationForm.postcode} onChange={e=>setLocationForm({...locationForm,postcode:e.target.value})}/></label><button className="qp-primary-button" type="submit" disabled={busy}>Add location <Plus size={16}/></button></form>}<div className="qp-ops-card-grid">{locations.map(loc=><article className="qp-ops-card" key={loc.id}><div className="qp-ops-card-top"><span className="qp-ops-icon"><MapPin size={18}/></span><span className={"qp-badge "+(loc.active?"ready":"paused")}>{loc.active?"Active":"Paused"}</span></div><h3>{loc.name}</h3><p>{[loc.address_line_1,loc.city,loc.postcode].filter(Boolean).join(", ")||"Address not supplied"}</p>{loc.is_default&&<small className="qp-default-label">DEFAULT LOCATION</small>}<div className="qp-ops-card-actions">{can("locations.manage")&&!loc.is_default&&loc.active&&<button className="qp-text-button" onClick={()=>void setDefaultLocation(loc.id)}>Make default</button>}{can("locations.manage")&&<button className="qp-text-button" onClick={()=>editLocation(loc)}>Edit details</button>}{can("locations.manage")&&<button className="qp-text-button" onClick={()=>void toggleOperation("location",loc.id,!loc.active)}>{loc.active?"Pause":"Reactivate"}</button>}</div></article>)}</div>
                {editingLocationId && <form className="qp-operation-form qp-location-editor" onSubmit={saveLocationEdit}>
                  <div className="qp-panel-head"><div><span className="qp-eyebrow">BRANCH SETTINGS</span><h3>Edit location</h3><p className="qp-panel-copy">Update address, contact details, local time zone and opening hours.</p></div><button className="qp-text-button" type="button" onClick={()=>setEditingLocationId(null)}>Cancel</button></div>
                  <div className="qp-fields-grid">
                    <label>Location name<input required minLength={2} value={locationEditForm.name} onChange={e=>setLocationEditForm({...locationEditForm,name:e.target.value})}/></label>
                    <label>Phone<input type="tel" value={locationEditForm.phone} onChange={e=>setLocationEditForm({...locationEditForm,phone:e.target.value})}/></label>
                    <label>Email<input type="email" value={locationEditForm.email} onChange={e=>setLocationEditForm({...locationEditForm,email:e.target.value})}/></label>
                    <label>Time zone<input required value={locationEditForm.timezone} onChange={e=>setLocationEditForm({...locationEditForm,timezone:e.target.value})} placeholder="Europe/London"/></label>
                    <label>Address line 1<input value={locationEditForm.addressLine1} onChange={e=>setLocationEditForm({...locationEditForm,addressLine1:e.target.value})}/></label>
                    <label>Address line 2<input value={locationEditForm.addressLine2} onChange={e=>setLocationEditForm({...locationEditForm,addressLine2:e.target.value})}/></label>
                    <label>City<input value={locationEditForm.city} onChange={e=>setLocationEditForm({...locationEditForm,city:e.target.value})}/></label>
                    <label>Postcode<input value={locationEditForm.postcode} onChange={e=>setLocationEditForm({...locationEditForm,postcode:e.target.value})}/></label>
                    <label className="qp-field-wide">Opening hours (JSON)<textarea rows={7} spellCheck={false} value={locationEditForm.openingHoursJson} onChange={e=>setLocationEditForm({...locationEditForm,openingHoursJson:e.target.value})}/><small>Use weekday names with open/close times, or set closed: true. Times use the location's local time zone.</small></label>
                  </div>
                  <button className="qp-primary-button" type="submit" disabled={busy}>Save location <Check size={16}/></button>
                </form>}
                <p className="qp-ops-report-note">Location details and opening hours can be edited. Staff-to-location assignment and branch QR attribution remain outstanding because QR identity is not yet membership-scoped.</p></section>}
              {tab==="team" && <section className="qp-panel qpt-team-panel">
                <div className="qp-panel-head">
                  <div><span className="qp-eyebrow">ORGANISATION ACCESS</span><h2>Team management</h2><p className="qp-panel-copy">Manage people, organisation membership, access roles and invitations from one place. Every permission is checked on the server.</p></div>
                  <span className="qp-badge ready">{staff.filter(person=>person.active && !person.removed_at).length} active members</span>
                </div>
                <div className="qpt-metrics">
                  <article><span>Members</span><strong>{staff.length}</strong><small>Across this organisation</small></article>
                  <article><span>Active</span><strong>{staff.filter(person=>person.active && !person.removed_at).length}</strong><small>Access enabled</small></article>
                  <article><span>Suspended</span><strong>{staff.filter(person=>!person.active && !person.removed_at).length}</strong><small>Can be restored</small></article>
                  <article><span>Pending invitations</span><strong>{pendingInvitations.filter(invite=>invite.status==="pending").length}</strong><small>Awaiting acceptance</small></article>
                </div>
                <div className="qpt-section-tabs" role="tablist" aria-label="Team management sections">
                  <button type="button" className={teamSection==="members"?"active":""} onClick={()=>setTeamSection("members")}><Users size={15}/> Members <span>{staff.length}</span></button>
                  <button type="button" className={teamSection==="invitations"?"active":""} onClick={()=>setTeamSection("invitations")}><ShieldCheck size={15}/> Invitations <span>{pendingInvitations.filter(invite=>invite.status==="pending").length}</span></button>
                  <button type="button" className={teamSection==="roles"?"active":""} onClick={()=>setTeamSection("roles")}><KeyRound size={15}/> Roles & permissions <span>{teamRoles.filter(role=>!role.archived_at).length}</span></button>
                  {teamCapabilities.canViewActivity && <button type="button" className={teamSection==="activity"?"active":""} onClick={()=>setTeamSection("activity")}><Activity size={15}/> Activity <span>{teamAuditActivity.length}</span></button>}
                </div>

                {teamSection==="members" && <>
                  <div className="qpt-directory-head">
                    <div><span className="qp-eyebrow">PEOPLE DIRECTORY</span><h3>Organisation members</h3><p>Each person has an independent QuickPay identity and a separate membership in this business.</p></div>
                    <div className="qp-staff-filters">
                      <label className="qp-staff-search"><Search size={16}/><input value={staffSearch} onChange={e=>setStaffSearch(e.target.value)} placeholder="Search people…" aria-label="Search team members"/></label>
                      <select className="qp-staff-filter" value={staffStatusFilter} onChange={event=>setStaffStatusFilter(event.target.value as typeof staffStatusFilter)} aria-label="Filter team members"><option value="all">All members</option><option value="active">Active</option><option value="paused">Suspended</option><option value="removed">Removed</option></select>
                    </div>
                  </div>
                  {teamCapabilities.canInvite && <form className="qpt-invite-form" onSubmit={inviteStaff}>
                    <div className="qpt-invite-intro"><span className="qpt-invite-icon"><Plus size={18}/></span><div><strong>Add a team member</strong><p>Invite a new person or send a secure sign-in link to an existing QuickPay account.</p></div></div>
                    <div className="qp-inline-form">
                      <label>Full name <b>Required</b><input value={staffName} onChange={e=>setStaffName(e.target.value)} required minLength={2} maxLength={100} placeholder="First and last name"/></label>
                      <label>Work email <b>Required</b><input type="email" value={staffEmail} onChange={e=>setStaffEmail(e.target.value)} required maxLength={254} placeholder="name@business.co.uk"/></label>
                      <label>Job title <span>Optional</span><input value={staffJobTitle} onChange={e=>setStaffJobTitle(e.target.value)} maxLength={80} placeholder="e.g. Store assistant"/></label>
                      <label>Department <span>Optional</span><input value={staffDepartment} onChange={e=>setStaffDepartment(e.target.value)} maxLength={80} placeholder="e.g. Front of house"/></label>
                      <label>Contact phone <span>Optional</span><input type="tel" value={staffPhone} onChange={e=>setStaffPhone(e.target.value)} maxLength={40} placeholder="+44…"/></label>
                      <label>Assigned location <span>Optional</span><select value={staffLocationId} onChange={e=>setStaffLocationId(e.target.value)}><option value="">No location assigned</option>{locations.filter(location=>location.active).map(location=><option key={location.id} value={location.id}>{location.name}</option>)}</select></label>
                      <label>Access role<select required value={staffRoleId} onChange={e=>setStaffRoleId(e.target.value)}><option value="">Choose a role</option>{teamRoles.filter(role=>role.is_assignable && !role.archived_at && role.system_key!=="owner").map(role=><option key={role.id} value={role.id}>{role.name}</option>)}</select></label>
                    </div>
                    <div className="qpt-invite-footer"><span><ShieldCheck size={15}/> Each person verifies their own identity. Passwords are never shared.</span><button className="qp-primary-button" type="submit" disabled={busy || !staffRoleId}><Plus size={16}/> Send secure invite</button></div>
                  </form>}
                  {filteredStaff.length===0 ? <div className="qp-empty-state"><Users size={24}/><strong>{staff.length===0?"No members yet":"No matching members"}</strong><span>{staff.length===0?"Invite the first person to this organisation.":"Try adjusting your search or status filter."}</span></div> :
                    <div className="qp-staff-grid">{filteredStaff.map(person=><article className="qp-staff-card qpt-member-card" key={person.membership_id}>
                      <div className="qp-staff-card-heading"><span className="qp-avatar">{person.display_name.slice(0,1).toUpperCase()}</span><div><h3>{person.display_name}</h3><p>{person.job_title || person.department || "Team member"}</p></div><span className={"qp-badge "+(person.role_system_key==="owner"?"ready":person.removed_at?"removed":person.active?"ready":"paused")}>{person.removed_at?"Removed":person.active?"Active":"Suspended"}</span></div>
                      <div className="qp-staff-login-id"><span>QUICKPAY ACCOUNT</span><strong>{person.email || "Email unavailable"}</strong></div>
                      <div className="qpt-member-role">
                        <span>Assigned role</span>
                        {teamCapabilities.canManageMembers && person.role_system_key!=="owner" ? <select value={person.role_id || ""} onChange={e=>void changeMemberRole(person,e.target.value)} disabled={busy} aria-label={"Role for "+person.display_name}>
                          {teamRoles.filter(role=>role.is_assignable && !role.archived_at && role.system_key!=="owner").map(role=><option key={role.id} value={role.id}>{role.name}</option>)}
                        </select> : <strong>{person.role_name || "Member"}</strong>}
                      </div>
                      <div className="qp-staff-meta"><span>{person.location_name || "No location assigned"}</span><span>Joined {new Date(person.created_at).toLocaleDateString("en-GB")}</span><span>{person.last_active_at ? "Seen "+new Date(person.last_active_at).toLocaleDateString("en-GB") : "Not yet active"}</span></div>
                      <div className="qp-staff-card-actions">
                        {person.qr?.active ? <button className="qp-secondary-button" onClick={()=>setQrPreview({display_name:person.display_name,qr:person.qr,typeLabel:"INDIVIDUAL TEAM QR",description:"This payment destination is assigned to this member's membership in the selected business."})}><QrCode size={15}/> QR code</button> : <span className="qp-muted-label">{person.role_system_key==="owner"?"Workspace owner":"No active QR"}</span>}
                        {teamCapabilities.canManageMembers && person.role_system_key!=="owner" && !person.removed_at && <button className="qp-icon-button" type="button" onClick={()=>openStaffEditor(person)} aria-label={"Edit "+person.display_name} title="Edit member details"><Pencil size={15}/></button>}
                        {teamCapabilities.canManageMembers && person.role_system_key!=="owner" && !person.removed_at && <button className="qp-staff-toggle" disabled={busy} onClick={()=>void toggleStaff(person)}>{person.active?"Suspend":"Reactivate"}</button>}
                        {teamCapabilities.canManageMembers && person.role_system_key!=="owner" && !person.removed_at && <button className="qp-staff-remove" type="button" disabled={busy} onClick={()=>setRemovedStaffCandidate(person)}><Trash2 size={14}/> Remove</button>}
                        {teamCapabilities.canManageMembers && person.role_system_key!=="owner" && person.removed_at && <button className="qp-secondary-button" type="button" disabled={busy} onClick={()=>void restoreStaffMember(person)}>Restore membership</button>}
                      </div>
                    </article>)}</div>}
                </>}

                {teamSection==="invitations" && <div className="qpt-invitations-section">
                  <div className="qpt-directory-head"><div><span className="qp-eyebrow">INVITATION LIFECYCLE</span><h3>Invitation history</h3><p>Track pending, accepted, revoked and expired invitations. Re-sending a link renews its expiry.</p></div>{teamCapabilities.canInvite && <span className="qp-badge ready">Resend enabled</span>}</div>
                  {pendingInvitations.length===0 ? <div className="qp-empty-state"><ShieldCheck size={24}/><strong>No invitations yet</strong><span>Invitations you send will appear here with their current status.</span></div> :
                    <div className="qpt-invitation-list">{pendingInvitations.map(invite=><article key={invite.id} className="qpt-invitation-row">
                      <span className="qpt-invitation-icon"><Users size={17}/></span>
                      <div className="qpt-invitation-person"><strong>{invite.display_name}</strong><span>{invite.invited_email}</span></div>
                      <div className="qpt-invitation-role"><strong>{invite.role_name || "Assigned role"}</strong><small>Created {new Date(invite.created_at).toLocaleDateString("en-GB")}</small></div>
                      <span className={"qp-badge "+(invite.status==="accepted"?"ready":invite.status==="pending"?"pending":"paused")}>{invite.status}</span>
                      {invite.status==="pending" && teamCapabilities.canInvite && <div className="qpt-invitation-actions"><button type="button" className="qp-text-button" disabled={busy} onClick={()=>void resendInvitation(invite.id)}>Resend</button><button type="button" className="qp-text-button" disabled={busy} onClick={()=>void revokeInvitation(invite.id)}>Revoke</button></div>}
                      {invite.status==="pending" && <small className="qpt-expiry">Expires {new Date(invite.expires_at).toLocaleString("en-GB")}</small>}
                    </article>)}</div>}
                </div>}

                {teamSection==="activity" && <div className="qpt-activity-section">
                  <div className="qpt-directory-head"><div><span className="qp-eyebrow">AUDIT TRAIL</span><h3>Team activity</h3><p>Important access, invitation and role changes are recorded against this organisation.</p></div><span className="qp-badge ready">{teamAuditActivity.length} recent events</span></div>
                  {teamAuditActivity.length===0 ? <div className="qp-empty-state"><Activity size={24}/><strong>No team activity yet</strong><span>Team invitations, role changes and access updates will appear here.</span></div> :
                    <div className="qpt-activity-list">{teamAuditActivity.map(item=><article key={item.id} className="qpt-activity-row">
                      <span className="qpt-activity-marker"><Activity size={15}/></span>
                      <div className="qpt-activity-main"><strong>{item.action.replace(/^(team|staff)\./,"").replace(/[._]/g," ")}</strong><span>{item.actor_name} · {item.target_type.replace(/_/g," ")}</span></div>
                      <time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString("en-GB")}</time>
                    </article>)}</div>}
                </div>}

                {teamSection==="roles" && <div className="qpt-roles-section">
                  <div className="qpt-directory-head"><div><span className="qp-eyebrow">ACCESS CONTROL</span><h3>Roles & permissions</h3><p>Roles define what a person can do. Access is checked on each server request, not just hidden in the interface.</p></div><span className="qp-badge ready">{teamRoles.filter(role=>!role.archived_at).length} available roles</span></div>
                  <div className="qpt-role-grid">{teamRoles.filter(role=>!role.archived_at).map(role=><article className="qpt-role-card" key={role.id}>
                    <div className="qpt-role-top"><span className={role.is_system?"qpt-system-role":"qpt-custom-role"}>{role.is_system?"BUILT-IN ROLE":"CUSTOM ROLE"}</span><span className="qp-badge ready">{role.member_count} members</span></div>
                    <h4>{role.name}</h4><p>{role.description || "No description provided."}</p>
                    <div className="qpt-role-permissions">{role.permission_keys.slice(0,5).map(key=><span key={key}>{teamPermissions.find(permission=>permission.permission_key===key)?.label || key}</span>)}{role.permission_keys.length>5&&<span>+{role.permission_keys.length-5} more permissions</span>}</div>
                    {teamCapabilities.canManageRoles && !role.is_system && <div className="qpt-role-actions"><button type="button" className="qp-text-button" onClick={()=>setRoleDraft({id:role.id,name:role.name,description:role.description,permissionKeys:role.permission_keys})}>Edit role</button><button type="button" className="qp-text-button" disabled={busy || role.member_count>0} onClick={()=>void archiveTeamRole(role.id)}>Archive</button></div>}
                  </article>)}</div>
                  {teamCapabilities.canManageRoles && <form className="qpt-role-builder" onSubmit={saveTeamRole}>
                    <div className="qpt-directory-head"><div><span className="qp-eyebrow">{roleDraft.id?"EDIT CUSTOM ROLE":"ROLE BUILDER"}</span><h3>{roleDraft.id?"Update a role":"Create a custom role"}</h3><p>Start with a narrow set of permissions and grant only what the role needs.</p></div>{roleDraft.id&&<button className="qp-text-button" type="button" onClick={()=>setRoleDraft({id:"",name:"",description:"",permissionKeys:["overview.view","payments.view"]})}>Cancel edit</button>}</div>
                    <div className="qpt-role-form-fields"><label>Role name<input value={roleDraft.name} onChange={e=>setRoleDraft({...roleDraft,name:e.target.value})} required minLength={2} maxLength={60} placeholder="e.g. Payment supervisor"/></label><label>Description<input value={roleDraft.description} onChange={e=>setRoleDraft({...roleDraft,description:e.target.value})} maxLength={240} placeholder="What should this team role be used for?"/></label></div>
                    <div className="qpt-permission-groups">{[...new Set(teamPermissions.filter(permission=>!["business.delete","team.owner_transfer","team.manage_roles"].includes(permission.permission_key)).map(permission=>permission.category))].map(category=><section key={category}><h4>{category.replace(/_/g," ")}</h4><div>{teamPermissions.filter(permission=>permission.category===category && !["business.delete","team.owner_transfer","team.manage_roles"].includes(permission.permission_key)).map(permission=><label key={permission.permission_key} className="qpt-permission-option"><input type="checkbox" checked={roleDraft.permissionKeys.includes(permission.permission_key)} onChange={e=>setRoleDraft(current=>({...current,permissionKeys:e.target.checked?[...current.permissionKeys,permission.permission_key]:current.permissionKeys.filter(key=>key!==permission.permission_key)}))}/><span><strong>{permission.label}{permission.sensitive&&<em> Sensitive</em>}</strong><small>{permission.description}</small></span></label>)}</div></section>)}</div>
                    <div className="qpt-role-builder-footer"><span>{roleDraft.permissionKeys.length} permissions selected. Critical organisation controls remain protected.</span><button className="qp-primary-button" type="submit" disabled={busy || roleDraft.name.trim().length<2 || roleDraft.permissionKeys.length===0}>{roleDraft.id?"Save role":"Create role"}</button></div>
                  </form>}
                  {!teamCapabilities.canManageRoles && <div className="qpt-role-note"><ShieldCheck size={17}/> Only authorised role administrators can create or change custom roles.</div>}
                </div>}
              </section>}

              {tab==="payments" && <section className="qp-panel">
                <div className="qp-panel-head qp-payments-heading">
                  <div><span className="qp-eyebrow">PAYMENT ACTIVITY</span><h2>Business transactions</h2><p className="qp-panel-copy">Search and filter the complete business ledger. Payments are recorded only after a signed provider confirmation.</p></div>
                  <div className="qp-payments-actions">
                    <span className="qp-badge pending">Provider-confirmed ledger</span>
                    <button className="qp-secondary-button" type="button" onClick={()=>void loadPayments(paymentPage)} disabled={paymentLoading||busy}>Refresh</button>
                    <button className="qp-secondary-button" type="button" onClick={()=>void downloadPaymentsCsv()} disabled={!paymentTotal || busy}><ArrowDownToLine size={15}/> Export CSV</button>
                  </div>
                </div>
                <div className="qp-payment-summary">
                  <article><small>Recorded transactions</small><strong>{paymentSummary.transactionCount}</strong></article>
                  <article><small>Gross processed</small><strong>{currency(paymentSummary.grossPence)}</strong></article>
                  <article><small>Refunded</small><strong>{currency(paymentSummary.refundedPence)}</strong></article>
                  <article><small>Net after refunds</small><strong>{currency(paymentSummary.netPence)}</strong></article>
                </div>
                {paymentSummary.transactionCount===0 ? (
                  <div className="qp-empty-state"><Receipt size={25}/><strong>No payments recorded yet</strong><span>Payments will appear here after a business payment has been confirmed by the provider.</span></div>
                ) : <>
                  <div className="qp-payment-filters">
                    <input value={paymentSearch} onChange={event=>{setPaymentSearch(event.target.value);setPaymentPage(1);}} placeholder={can("customers.view_sensitive") ? "Search reference, staff or customer email…" : "Search reference or staff…"} aria-label="Search payments"/>
                    <select value={paymentStatusFilter} onChange={event=>{setPaymentStatusFilter(event.target.value);setPaymentPage(1);}} aria-label="Filter payment status">
                      <option value="all">All statuses</option><option value="paid">Paid</option><option value="partially_refunded">Partially refunded</option><option value="refunded">Refunded</option><option value="failed">Failed</option>
                    </select>
                    <select value={paymentRange} onChange={event=>{setPaymentRange(event.target.value);setPaymentPage(1);}} aria-label="Filter payment date">
                      <option value="all">All dates</option><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option>
                    </select>
                  </div>
                  {paymentLoading && <p className="qp-payment-loading">Updating transaction results…</p>}
                  <div className="qp-table-wrap"><table className="qp-payments-table"><thead><tr><th>Payment</th><th>Staff member</th><th>Subtotal</th><th>Tax</th><th>Tip</th><th>Total</th><th>Status</th><th>Date</th><th>Details</th>{can("payments.refund")&&<th>Actions</th>}</tr></thead><tbody>
                    {filteredPayments.map(payment=><tr key={payment.id}>
                      <td><strong>{payment.reference || "Service payment"}</strong><small>{payment.customerEmail || "Customer email not shared"}</small></td>
                      <td>{payment.staffName}</td><td>{currency(payment.subtotalPence)}</td><td>{currency(payment.taxAmountPence)}</td><td>{currency(payment.tipPence)}</td><td><strong>{currency(payment.totalAmountPence)}</strong></td>
                      <td><span className={"qp-payment-status "+(payment.status==="paid"?"paid":payment.status==="partially_refunded"||payment.status==="refunded"?"refunded":"pending")}>{payment.status.replace("_"," ")}</span></td>
                      <td>{new Date(payment.paidAt || payment.createdAt).toLocaleDateString("en-GB")}</td>
                      <td><button className="qp-payment-detail-button" type="button" onClick={()=>void openPaymentDetails(payment.id)}>View</button></td>
                      {can("payments.refund")&&<td>{payment.refundPending
                        ? <span className="qp-refund-pending">Refund pending</span>
                        : (payment.status==="paid"||payment.status==="partially_refunded")&&payment.refundablePence>0&&providerStatus?.connection_status==="active"&&stripeConnectTestOnly
                          ? <button className="qp-refund-button" type="button" disabled={busy} onClick={()=>refundPayment(payment)}>Refund</button>
                          : <span className="qp-ops-muted">—</span>}</td>}
                    </tr>)}
                  </tbody></table></div>
                  {filteredPayments.length===0 && <div className="qp-filter-empty">No transactions match these filters.</div>}
                  <div className="qp-pagination"><span>Page {paymentPage} · {paymentTotal.toLocaleString("en-GB")} matching records</span><div>
                    <button className="qp-secondary-button" type="button" disabled={paymentLoading||paymentPage<=1} onClick={()=>changePaymentPage(paymentPage-1)}>Previous</button>
                    <button className="qp-secondary-button" type="button" disabled={paymentLoading||paymentPage*100>=paymentTotal} onClick={()=>changePaymentPage(paymentPage+1)}>Next</button>
                  </div></div>
                </>}
                {refundDraft && <div className="qp-refund-dialog-backdrop" role="presentation" onClick={()=>setRefundDraft(null)}>
                  <form className="qp-refund-dialog" role="dialog" aria-modal="true" aria-labelledby="qp-refund-title" onClick={event=>event.stopPropagation()} onSubmit={submitRefund}>
                    <span className="qp-eyebrow">TEST-MODE REFUND</span><h3 id="qp-refund-title">Refund payment</h3>
                    <p>This sends money back to the original payment method through the business's connected Stripe test account. The ledger updates after Stripe confirms the outcome.</p>
                    <div className="qp-refund-reference"><span>{refundDraft.payment.reference || "Service payment"}</span><strong>Remaining {currency(refundDraft.payment.refundablePence)}</strong></div>
                    <label>Refund amount (£)<input type="number" min="0.01" max={(refundDraft.payment.refundablePence/100).toFixed(2)} step="0.01" required value={refundDraft.amount} onChange={event=>setRefundDraft({...refundDraft,amount:event.target.value})}/></label>
                    {error && <p className="qp-refund-error" role="alert">{error}</p>}
                    <div className="qp-editor-actions"><button className="qp-secondary-button" type="button" onClick={()=>setRefundDraft(null)}>Cancel</button><button className="qp-refund-button" type="submit" disabled={busy}>{busy?"Sending…":"Confirm refund"}</button></div>
                  </form>
                </div>}
              </section>}

              {tab==="disputes" && <section className="qp-panel qp-ops-panel">
                <div className="qp-panel-head">
                  <div><span className="qp-eyebrow">PAYMENT PROTECTION</span><h2>Disputes</h2><p className="qp-panel-copy">Disputes reported by Stripe for payments made on this business's connected account.</p></div>
                  <span className="qp-badge pending">{disputes.filter(item=>!["won","lost","warning_closed","charge_refunded","expired"].includes(item.status)).length} active</span>
                </div>
                <div className="qp-payment-alerts">
                  <div className="qp-payment-alerts-head"><div><h3>Payment alerts</h3><p>Important updates from your connected payment account.</p></div><span className="qp-badge pending">{paymentNotifications.filter(item=>!item.readAt).length} unread</span></div>
                  {paymentNotifications.length ? <div className="qp-payment-alert-list">{paymentNotifications.map(item=><article className={`qp-payment-alert-row severity-${item.severity} ${item.readAt?"is-read":""}`} key={item.id}>
                    <span className="qp-payment-alert-marker" aria-hidden="true"/>
                    <div className="qp-payment-alert-copy"><strong>{item.title}</strong><p>{item.message}</p><small>{item.category} · {new Date(item.createdAt).toLocaleString("en-GB")}</small></div>
                    {!item.readAt && <button className="qp-payment-detail-button" type="button" disabled={paymentNotificationsLoading} onClick={()=>void markPaymentNotificationRead(item.id)}>Mark read</button>}
                    {item.readAt && <span className="qp-ops-muted">Read</span>}
                  </article>)}</div> : <div className="qp-payment-alert-empty">No payment alerts. New dispute and failed-payout events will appear here.</div>}
                </div>
                {disputes.length ? <div className="qp-dispute-list">{disputes.map(dispute=><article className="qp-dispute-row" key={dispute.id}>
                  <div className="qp-dispute-main"><span className="qp-dispute-icon"><ShieldCheck size={18}/></span><div><strong>{dispute.paymentReference}</strong><small>{dispute.reason?.replace(/_/g," ")||"Payment dispute"} · {dispute.staffName}</small><small>Opened {dispute.createdAt?new Date(dispute.createdAt).toLocaleDateString("en-GB"):"date unavailable"}</small></div></div>
                  <div className="qp-dispute-amount"><strong>{dispute.currency==="GBP"?currency(dispute.amountPence):new Intl.NumberFormat("en-GB",{style:"currency",currency:dispute.currency}).format(dispute.amountPence/100)}</strong><span className={"qp-payment-status "+(["won","warning_closed","charge_refunded"].includes(dispute.status)?"paid":["lost","expired"].includes(dispute.status)?"pending":"refunded")}>{dispute.status.replace(/_/g," ")}</span></div>
                  <div className="qp-dispute-deadline"><small>Evidence due</small><strong>{dispute.evidenceDueAt?new Date(dispute.evidenceDueAt).toLocaleDateString("en-GB"):"No deadline reported"}</strong><button className="qp-payment-detail-button" type="button" onClick={()=>void openPaymentDetails(dispute.paymentId)}>View payment</button></div>
                </article>)}</div> : <div className="qp-empty-state"><ShieldCheck size={24}/><strong>No disputes recorded</strong><span>Stripe dispute notifications for connected-account payments will appear here.</span></div>}
                <p className="qp-ops-report-note">Dispute evidence and submissions remain managed in the business's Full Stripe Dashboard. QuickPay tracks the lifecycle and deadline; it does not submit evidence automatically.</p>
              </section>}
              {tab==="activity" && <section className="qp-panel qp-activity-page">
                <div className="qp-panel-head"><div><span className="qp-eyebrow">AUDIT TRAIL</span><h2>Workspace activity</h2><p className="qp-panel-copy">A record of staff and business changes saved by the workspace.</p></div><span className="qp-badge ready">{activity.length} recent events</span></div>
                {activity.length ? <div className="qph-full-activity">{activity.map(item=><article key={item.id}><span><Activity size={16}/></span><div><strong>{item.action.replace(/\./g," ")}</strong><p>{item.target_type}{item.target_id?" · "+item.target_id.slice(0,12):""}</p></div><time>{new Date(item.created_at).toLocaleString("en-GB")}</time></article>)}</div> : <div className="qp-empty-state"><Activity size={24}/><strong>No activity recorded yet</strong><span>When someone changes business or team settings, it will be listed here.</span></div>}
                <p className="qph-note">This view currently shows the latest 30 audit events available from the database.</p>
              </section>}

              {tab==="account" && <section className="qp-panel qp-account-page">
                <div className="qp-panel-head"><div><span className="qp-eyebrow">PERSONAL ACCESS</span><h2>Account &amp; security</h2><p className="qp-panel-copy">Manage the account you use to access QuickPay and review the controls around it.</p></div><span className="qp-section-icon"><QuickPayIcon name="protected" placement="business-dashboard.protected-security" fallback="ShieldCheck" size={21}/></span></div>
                <div className="qph-account-grid">
                  <article><small>SIGNED-IN EMAIL</small><strong>{accountEmail||"Email unavailable"}</strong><span>Personal QuickPay sign-in</span></article>
                  <article><small>WORKSPACE ACCESS</small><strong>{business?.roleName || business?.role || "—"}</strong><span>{business?.name||"No selected business"}</span></article>
                  <article><small>SECURITY</small><strong><QuickPayIcon name="protected" placement="business-dashboard.protected-password" fallback="ShieldCheck" size={16}/> Password protected</strong><span>Re-authentication is required before destructive actions.</span></article>
                </div>
                <div className="qph-security-note"><QuickPayIcon name="protected" placement="business-dashboard.protected-note" fallback="ShieldCheck" size={20}/><div><strong>Keep access personal</strong><p>Every person should use their own verified QuickPay account. Invite team members with only the access they need, review remembered browsers regularly, and suspend or remove access when someone leaves.</p></div></div>
                <RememberedDevices endpoint="/api/business/sessions" token={session?.access_token} title="Remembered browsers" description="Review browsers with access to your QuickPay account. You can sign out any device you no longer recognise."/>
                <div className="qph-danger-zone"><div><span className="qph-overline">DANGER ZONE</span><h3>Delete your QuickPay account</h3><p>Account deletion is separate from business closure. Every business must be closed or transferred and every team membership removed first. Payment records that must be retained are never silently erased.</p></div>{isOwner ? <button className="qph-danger-button" type="button" onClick={()=>{setAccountDeleteEmail("");setAccountDeletePhrase("");setAccountDeletePassword("");setAccountDeleteOpen(true);}}>Delete account <Trash2 size={15}/></button> : <span className="qph-danger-unavailable">Ask the business owner to remove your workspace access first.</span>}</div>
              </section>}

              {tab==="settings" && <section className="qp-panel qp-connect-panel">
                <div className="qp-panel-head">
                  <div><span className="qp-eyebrow">PAYMENT PROVIDER</span><h2>Connect your business payments</h2>
                    <p className="qp-panel-copy">Each business connects its own Stripe account. Direct charges are created on that business account, not in a shared QuickPay balance.</p>
                  </div>
                  <span className={"qp-badge "+(providerStatus?.connection_status==="active"?"ready":"pending")}>
                    {providerStatus?.connection_status==="active"?"Connected":providerStatus?.hasConnectedAccount?"Setup required":"Not connected"}
                  </span>
                </div>
                <div className="qp-connect-summary">
                  <span className="qp-connect-provider-icon"><CreditCard size={21}/></span>
                  <div className="qp-connect-summary-copy">
                    <strong>Stripe payments</strong>
                    <p>{providerStatus?.hasConnectedAccount
                      ? "A connected account exists for this business."
                      : "Use your existing Stripe sign-in to create a dedicated QuickPay connected account, or create a new Stripe sign-in. Stripe may let you reuse your legal-entity details."}</p>
                    {providerStatus?.accountReferenceLast4 && <small>Connected account ending ···· {providerStatus.accountReferenceLast4}</small>}
                  </div>
                  <span className={"qp-badge "+(providerStatus?.connection_status==="active"?"ready":"pending")}>
                    {providerStatus?.connection_status==="active"?"Ready":providerStatus?.connection_status==="restricted"?"Action required":providerStatus?.connection_status==="pending"?"Pending":"Not started"}
                  </span>
                </div>
                {providerStatus?.requirements_due?.length ? <div className="qp-connect-requirements">
                  <ShieldCheck size={16}/><span>Stripe reports {providerStatus.requirements_due.length} outstanding requirement{providerStatus.requirements_due.length===1?"":"s"}. Complete them in Stripe's secure onboarding.</span>
                </div> : null}
                <div className="qp-connect-safety-note">
                  <ShieldCheck size={17}/>
                  <p><strong>Test environment only.</strong> This integration is locked to Stripe test mode. No real customer payments or payouts can be made. Only an eligible adult who is authorised to represent the business should complete any real-world provider verification; do not enter real identity or banking information into test mode.</p>
                </div>
                <div className="qp-connect-actions">
                  {can("provider.manage") && <button className="qp-primary-button" type="button" onClick={()=>void startStripeOnboarding()} disabled={busy || !stripeConnectEnabled || !stripeConnectTestOnly}>
                    {busy?"Opening Stripe…":providerStatus?.hasConnectedAccount?"Continue Stripe setup":"Connect Stripe"} <ArrowUpRight size={16}/>
                  </button>}
                  {can("provider.manage") && providerStatus?.hasConnectedAccount && <button className="qp-secondary-button" type="button" onClick={()=>void refreshStripeProviderStatus()} disabled={busy}>
                    Refresh provider status <Activity size={15}/>
                  </button>}
                  {!stripeConnectEnabled && <div className="qp-connect-setup-warning" role="status" aria-live="polite">
                    <div className="qp-connect-setup-heading">
                      <strong>Stripe Connect is waiting for deployment setup</strong>
                      <p>QuickPay keeps connected payments disabled until the test key, both webhook destinations and the test-only safeguards are in place.</p>
                    </div>
                    {stripeConnectSetupIssues.length > 0
                      ? <ol>{stripeConnectSetupIssues.map((item, index) => <li key={index}>{item}</li>)}</ol>
                      : <p>Setup status could not be loaded. Refresh the page or ask the platform administrator to check the provider configuration.</p>}
                    {stripeConnectWebhookEndpoints && <div className="qp-connect-webhook-list">
                      <span>Register these two destinations in the Stripe test environment:</span>
                      <div><small>Connected-account payments, refunds, disputes and payouts</small><code>{stripeConnectWebhookEndpoints.connectedAccounts}</code></div>
                      <div><small>Accounts v2 connected-account status events</small><code>{stripeConnectWebhookEndpoints.accountStatusEvents}</code></div>
                      <p>Keep the two signing secrets separate and store them only in Vercel environment variables. Never paste secret values into QuickPay.</p>
                    </div>}
                    <p className="qp-connect-setup-owner-note">An eligible adult authorised to represent the platform must complete provider-side setup. This deployment remains test-mode-only; live payments are not enabled.</p>
                  </div>}
                </div>
                <p className="qp-connect-footnote">Configuration: Stripe Accounts v2 · Full Stripe Dashboard · Stripe collects its processing fees · Stripe manages connected-account negative balances · Direct charges.</p>
              </section>}

              {tab==="settings" && <section className="qp-panel qp-form-panel">
                <div className="qp-panel-head"><div><span className="qp-eyebrow">BUSINESS IDENTITY</span><h2>Customise your profile</h2><p className="qp-panel-copy">These details will be used on your business workspace and future customer payment pages.</p></div><span className="qp-section-icon"><Palette size={19}/></span></div>
                <form className="qp-settings-form qp-profile-form" onSubmit={saveProfile}>
                  <div className="qp-profile-section"><span className="qp-eyebrow">PUBLIC &amp; LEGAL IDENTITY</span><div className="qp-fields-grid">
                    <label>Trading / public name<input value={profileName} onChange={e=>setProfileName(e.target.value)} required maxLength={120}/></label>
                    <label>Legal business name<input value={profileLegalName} onChange={e=>setProfileLegalName(e.target.value)} required maxLength={160}/></label>
                    <label>Business structure<select value={profileBusinessType} onChange={e=>setProfileBusinessType(e.target.value)}><option value="sole_trader">Sole trader</option><option value="limited_company">Limited company</option><option value="partnership">Partnership</option><option value="llp">Limited liability partnership (LLP)</option><option value="charity">Charity / non-profit</option><option value="other">Other</option></select></label>
                    <label>Industry<input value={profileIndustry} onChange={e=>setProfileIndustry(e.target.value)} maxLength={80}/></label>
                    <label className="qp-field-wide">Business description<textarea value={profileDescription} onChange={e=>setProfileDescription(e.target.value)} required minLength={20} maxLength={500} rows={4} placeholder="Describe what your business sells or the services it provides."/></label>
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
                  <button className="qp-primary-button" type="submit" disabled={busy || !can("business.settings")}>Save business profile <ArrowUpRight size={17}/></button>
                </form>
                {isOwner && <div className="qph-danger-zone qph-business-danger"><div><span className="qph-overline">DANGER ZONE</span><h3>Close this business workspace</h3><p>Available only when there are no payment records, issued invoices or connected provider accounts. Staff access is disabled and personal details are removed. Financial history is never silently erased.</p></div><button className="qph-danger-button" type="button" onClick={()=>{setBusinessDeleteName("");setBusinessDeletePhrase("");setBusinessDeletePassword("");setBusinessDeleteOpen(true);}}>Delete business <Trash2 size={15}/></button></div>}
              </section>}
            </>
          )}
        </div>
      </section>

      {removedStaffCandidate && <div className="qp-modal-backdrop" role="presentation" onClick={()=>setRemovedStaffCandidate(null)}><section className="qp-editor-modal qp-danger-modal" role="dialog" aria-modal="true" aria-labelledby="qp-remove-staff-title" onClick={event=>event.stopPropagation()}>
        <button className="qp-modal-close" type="button" onClick={()=>setRemovedStaffCandidate(null)} aria-label="Close"><X size={18}/></button>
        <span className="qp-danger-icon"><Trash2 size={19}/></span><span className="qp-eyebrow">PEOPLE / ACCESS CONTROL</span>
        <h2 id="qp-remove-staff-title">Remove {removedStaffCandidate.display_name}?</h2>
        <p>Their QuickPay staff access and QR destination will be disabled. Their name and contact details are removed from the active team directory, but past payment attribution is retained for accurate records.</p>
        <div className="qph-impact-list"><span>Sign-in access stops</span><span>QR code is disabled</span><span>Past transactions remain attributed</span></div>
        <div className="qp-editor-actions"><button className="qp-secondary-button" type="button" onClick={()=>setRemovedStaffCandidate(null)}>Keep staff member</button><button className="qph-danger-button" type="button" onClick={()=>void removeStaffMember(removedStaffCandidate)} disabled={busy}>{busy?"Removing…":"Remove from team"} <Trash2 size={14}/></button></div>
      </section></div>}

      {businessDeleteOpen && business && <div className="qp-modal-backdrop" role="presentation" onClick={()=>setBusinessDeleteOpen(false)}><section className="qp-editor-modal qp-danger-modal qp-confirm-modal" role="dialog" aria-modal="true" aria-labelledby="qp-delete-business-title" onClick={event=>event.stopPropagation()}>
        <button className="qp-modal-close" type="button" onClick={()=>setBusinessDeleteOpen(false)} aria-label="Close"><X size={18}/></button>
        <span className="qp-danger-icon"><Trash2 size={19}/></span><span className="qp-eyebrow">IRREVERSIBLE WORKSPACE ACTION</span>
        <h2 id="qp-delete-business-title">Delete {business.name}</h2>
        <p>This closes the business workspace, removes its catalogue, locations, links and settings, disables its staff accounts and removes QR destinations. It is blocked if payment history, issued invoices or a connected provider account exists.</p>
        <form className="qp-editor-form" onSubmit={deleteBusinessWorkspace}>
          <label>Type the business name exactly<input value={businessDeleteName} onChange={event=>setBusinessDeleteName(event.target.value)} required autoComplete="off" placeholder={business.name}/></label>
          <label>Type DELETE BUSINESS<input value={businessDeletePhrase} onChange={event=>setBusinessDeletePhrase(event.target.value)} required autoComplete="off" placeholder="DELETE BUSINESS"/></label>
          <label>Confirm your password<input type="password" value={businessDeletePassword} onChange={event=>setBusinessDeletePassword(event.target.value)} required autoComplete="current-password" placeholder="Your owner account password"/></label>
          <p className="qph-confirm-footnote">Your password is checked directly with QuickPay authentication. It is not stored by this page.</p>
          <div className="qp-editor-actions"><button className="qp-secondary-button" type="button" onClick={()=>setBusinessDeleteOpen(false)}>Cancel</button><button className="qph-danger-button" type="submit" disabled={busy||businessDeleteName!==business.name||businessDeletePhrase!=="DELETE BUSINESS"||!businessDeletePassword}>{busy?"Closing workspace…":"Delete business"} <Trash2 size={14}/></button></div>
        </form>
      </section></div>}

      {accountDeleteOpen && <div className="qp-modal-backdrop" role="presentation" onClick={()=>setAccountDeleteOpen(false)}><section className="qp-editor-modal qp-danger-modal qp-confirm-modal" role="dialog" aria-modal="true" aria-labelledby="qp-delete-account-title" onClick={event=>event.stopPropagation()}>
        <button className="qp-modal-close" type="button" onClick={()=>setAccountDeleteOpen(false)} aria-label="Close"><X size={18}/></button>
        <span className="qp-danger-icon"><QuickPayIcon name="protected" placement="business-dashboard.protected-delete-warning" fallback="ShieldCheck" size={20}/></span><span className="qp-eyebrow">ACCOUNT CLOSURE</span>
        <h2 id="qp-delete-account-title">Delete your QuickPay account</h2>
        <p>This is separate from closing a business. You must first close or transfer every business workspace and leave any team you belong to. If a staff identity is required by payment history, deletion is blocked so financial records remain accurate.</p>
        <form className="qp-editor-form" onSubmit={deleteQuickPayAccount}>
          <label>Confirm account email<input type="email" value={accountDeleteEmail} onChange={event=>setAccountDeleteEmail(event.target.value)} required autoComplete="email" placeholder={accountEmail}/></label>
          <label>Type DELETE MY ACCOUNT<input value={accountDeletePhrase} onChange={event=>setAccountDeletePhrase(event.target.value)} required autoComplete="off" placeholder="DELETE MY ACCOUNT"/></label>
          <label>Confirm your password<input type="password" value={accountDeletePassword} onChange={event=>setAccountDeletePassword(event.target.value)} required autoComplete="current-password" placeholder="Your QuickPay password"/></label>
          <p className="qph-confirm-footnote">Deleting the login does not override legal financial-record retention. Records that must be kept are not erased by this action.</p>
          <div className="qp-editor-actions"><button className="qp-secondary-button" type="button" onClick={()=>setAccountDeleteOpen(false)}>Cancel</button><button className="qph-danger-button" type="submit" disabled={busy||accountDeleteEmail.toLowerCase()!==(accountEmail||"").toLowerCase()||accountDeletePhrase!=="DELETE MY ACCOUNT"||!accountDeletePassword}>{busy?"Deleting account…":"Delete my account"} <Trash2 size={14}/></button></div>
        </form>
      </section></div>}


      {payoutBreakdownLoading && <div className="qp-modal-backdrop" role="presentation"><section className="qp-editor-modal qp-payment-detail-modal" role="dialog" aria-modal="true"><div className="qp-spinner"/><p>Loading payout transactions…</p></section></div>}
      {payoutBreakdownError && !payoutBreakdown && <div className="qp-modal-backdrop" role="presentation" onClick={()=>setPayoutBreakdownError("")}><section className="qp-editor-modal qp-payment-detail-modal" role="dialog" aria-modal="true" onClick={event=>event.stopPropagation()}><button className="qp-modal-close" type="button" onClick={()=>setPayoutBreakdownError("")} aria-label="Close"><X size={18}/></button><span className="qp-eyebrow">PAYOUT RECONCILIATION</span><h2>Unable to load breakdown</h2><p>{payoutBreakdownError}</p></section></div>}
      {payoutBreakdown && <div className="qp-modal-backdrop" role="presentation" onClick={()=>setPayoutBreakdown(null)}>
        <section className="qp-editor-modal qp-payment-detail-modal qp-payout-detail-modal" role="dialog" aria-modal="true" aria-labelledby="qp-payout-detail-title" onClick={event=>event.stopPropagation()}>
          <button className="qp-modal-close" type="button" onClick={()=>setPayoutBreakdown(null)} aria-label="Close"><X size={18}/></button>
          <span className="qp-eyebrow">PROVIDER PAYOUT</span><h2 id="qp-payout-detail-title">Payout transaction breakdown</h2>
          <div className="qp-payment-detail-summary"><strong>{currency(payoutBreakdown.payout.amountPence)}</strong><span className={"qp-payment-status "+(payoutBreakdown.payout.status==="paid"?"paid":"refunded")}>{payoutBreakdown.payout.status.replace(/_/g," ")}</span></div>
          <div className="qp-payment-detail-grid">
            <div><small>Payout reference</small><strong>{payoutBreakdown.payout.id}</strong></div>
            <div><small>Arrival date</small><strong>{payoutBreakdown.payout.arrivalDate?new Date(payoutBreakdown.payout.arrivalDate).toLocaleDateString("en-GB"):"Not reported"}</strong></div>
            <div><small>Source amount total</small><strong>{currency(payoutBreakdown.summary.totalAmountPence)}</strong></div>
            <div><small>Stripe fees</small><strong>{currency(payoutBreakdown.summary.totalFeesPence)}</strong></div>
            <div><small>Net from included transactions</small><strong>{currency(payoutBreakdown.summary.totalNetPence)}</strong></div>
            <div><small>Difference to payout</small><strong>{currency(payoutBreakdown.summary.differencePence)}</strong></div>
          </div>
          <div className={"qp-payout-reconciliation "+(payoutBreakdown.summary.matched?"is-matched":payoutBreakdown.summary.complete?"needs-review":"is-partial")}>
            <strong>{payoutBreakdown.summary.matched?"Payout reconciled":payoutBreakdown.summary.complete?"Payout needs review":"Partial transaction list"}</strong>
            <span>{payoutBreakdown.summary.matched
              ? "The net of the listed contributing balance transactions matches the payout amount."
              : payoutBreakdown.summary.complete
                ? "The full list was retrieved, but the contributing transaction net differs from the payout amount. Check the Stripe Dashboard before treating this as reconciled."
                : "More than 1,000 balance transactions may be associated with this payout. The visible breakdown is incomplete and must not be treated as reconciled."}</span>
          </div>
          <div className="qp-payment-detail-history">
            <h3>Included balance transactions ({payoutBreakdown.summary.transactionCount})</h3>
            {payoutBreakdown.transactions.length ? <div className="qp-table-wrap"><table className="qp-payments-table"><thead><tr><th>Type</th><th>Description</th><th>Created</th><th>Amount</th><th>Fee</th><th>Net</th></tr></thead><tbody>
              {payoutBreakdown.transactions.map(item=><tr key={item.id}>
                <td>{item.type.replace(/_/g," ")}</td><td><strong>{item.description||item.sourceId||"Balance activity"}</strong><small>{item.sourceId||item.id}</small></td>
                <td>{new Date(item.createdAt).toLocaleDateString("en-GB")}</td>
                <td>{currency(item.amountPence)}</td><td>{currency(item.feePence)}</td><td><strong>{currency(item.netPence)}</strong></td>
              </tr>)}
            </tbody></table></div> : <p>No contributing balance transactions were returned for this payout yet.</p>}
          </div>
          <p className="qp-ops-report-note">Stripe can delay payout reconciliation data. Manual and instant payouts might not have an automatic itemised match. Stripe remains the source of truth.</p>
        </section>
      </div>}
      {paymentDetailLoading && <div className="qp-modal-backdrop" role="presentation"><section className="qp-editor-modal qp-payment-detail-modal" role="dialog" aria-modal="true"><div className="qp-spinner"/><p>Loading payment details…</p></section></div>}
      {paymentDetails && <div className="qp-modal-backdrop" role="presentation" onClick={()=>setPaymentDetails(null)}>
        <section className="qp-editor-modal qp-payment-detail-modal" role="dialog" aria-modal="true" aria-labelledby="qp-payment-detail-title" onClick={event=>event.stopPropagation()}>
          <button className="qp-modal-close" type="button" onClick={()=>setPaymentDetails(null)} aria-label="Close"><X size={18}/></button>
          <span className="qp-eyebrow">TRANSACTION RECORD</span><h2 id="qp-payment-detail-title">{paymentDetails.payment.reference||"Service payment"}</h2>
          <div className="qp-payment-detail-summary"><strong>{currency(paymentDetails.payment.totalAmountPence)}</strong><span className={"qp-payment-status "+(paymentDetails.payment.status==="paid"?"paid":"refunded")}>{paymentDetails.payment.status.replace(/_/g," ")}</span></div>
          <div className="qp-payment-detail-grid">
            <div><small>Paid</small><strong>{paymentDetails.payment.paidAt?new Date(paymentDetails.payment.paidAt).toLocaleString("en-GB"):"Not recorded"}</strong></div>
            <div><small>Staff member</small><strong>{paymentDetails.payment.staffName}</strong></div>
            <div><small>Subtotal</small><strong>{currency(paymentDetails.payment.subtotalPence)}</strong></div>
            <div><small>Tax recorded</small><strong>{currency(paymentDetails.payment.taxAmountPence)}</strong></div>
            <div><small>Tip</small><strong>{currency(paymentDetails.payment.tipPence)}</strong></div>
            <div><small>Refunded</small><strong>{currency(paymentDetails.payment.refundedPence)}</strong></div>
          </div>
          {paymentDetails.payment.customerEmail && <p className="qp-payment-detail-email">Receipt email: {paymentDetails.payment.customerEmail}</p>}
          {paymentDetails.receiptUrl && <a className="qp-secondary-button qp-payment-receipt-link" href={paymentDetails.receiptUrl} target="_blank" rel="noreferrer">Open Stripe receipt <ArrowUpRight size={15}/></a>}
          <div className="qp-payment-detail-history">
            <h3>Refund history</h3>
            {paymentDetails.refunds.length ? paymentDetails.refunds.map(refund=><article key={refund.id}><div><strong>{currency(refund.amountPence)}</strong><small>{new Date(refund.createdAt).toLocaleString("en-GB")}</small></div><span className={"qp-payment-status "+(refund.status==="succeeded"?"paid":refund.status==="failed"?"pending":"refunded")}>{refund.status}</span></article>) : <p>No refund attempts recorded.</p>}
          </div>
          <div className="qp-payment-detail-history">
            <h3>Disputes</h3>
            {paymentDetails.disputes.length ? paymentDetails.disputes.map(dispute=><article key={dispute.id}><div><strong>{dispute.reason?.replace(/_/g," ")||"Payment dispute"} · {currency(dispute.amountPence)}</strong><small>{dispute.evidenceDueAt?"Evidence due "+new Date(dispute.evidenceDueAt).toLocaleDateString("en-GB"):"No evidence deadline reported"}</small></div><span className="qp-payment-status refunded">{dispute.status.replace(/_/g," ")}</span></article>) : <p>No disputes recorded.</p>}
          </div>
        </section>
      </div>}
      {staffEditor && <div className="qp-modal-backdrop" role="presentation" onClick={()=>setStaffEditor(null)}><section className="qp-editor-modal" role="dialog" aria-modal="true" aria-labelledby="qp-staff-editor-title" onClick={event=>event.stopPropagation()}>
        <button className="qp-modal-close" type="button" onClick={()=>setStaffEditor(null)} aria-label="Close"><X size={18}/></button>
        <span className="qp-eyebrow">TEAM / STAFF PROFILE</span><h2 id="qp-staff-editor-title">Edit {staffEditor.display_name}</h2>
        <p>Update the employee's contact details and the location they belong to.</p>
        <form className="qp-editor-form" onSubmit={saveStaffEditor}>
          <label>Full name<input required minLength={2} maxLength={100} value={staffEditForm.displayName} onChange={event=>setStaffEditForm({...staffEditForm,displayName:event.target.value})}/></label>
          <label>QuickPay account email<input type="email" value={staffEditForm.email} readOnly disabled/><small>This verified sign-in address is managed by the account holder.</small></label>
          <label>Contact phone<input type="tel" maxLength={40} value={staffEditForm.phone} onChange={event=>setStaffEditForm({...staffEditForm,phone:event.target.value})}/></label>
          <label>Job title<input maxLength={80} value={staffEditForm.jobTitle} onChange={event=>setStaffEditForm({...staffEditForm,jobTitle:event.target.value})}/></label>
           <label>Department<input maxLength={80} value={staffEditForm.department} onChange={event=>setStaffEditForm({...staffEditForm,department:event.target.value})}/></label>
          <label>Assigned location<select value={staffEditForm.locationId} onChange={event=>setStaffEditForm({...staffEditForm,locationId:event.target.value})}><option value="">No location assigned</option>{locations.map(location=><option key={location.id} value={location.id}>{location.name}{location.active?"":" · Paused"}</option>)}</select></label>
          <div className="qp-editor-actions"><button className="qp-secondary-button" type="button" onClick={()=>setStaffEditor(null)}>Cancel</button><button className="qp-primary-button" type="submit" disabled={busy}>{busy?"Saving…":"Save staff profile"} <ArrowUpRight size={16}/></button></div>
        </form>
      </section></div>}

      {qrPreview && <div className="qp-modal-backdrop" role="presentation" onClick={()=>setQrPreview(null)}><section className="qp-qr-modal" role="dialog" aria-modal="true" aria-label="Payment QR code" onClick={e=>e.stopPropagation()}>
        <button className="qp-modal-close" onClick={()=>setQrPreview(null)} aria-label="Close"><X size={18}/></button>
        <span className="qp-eyebrow">{qrPreview.typeLabel}</span><h2>{qrPreview.display_name}</h2>
        <div className="qp-qr-canvas"><QRCodeSVG value={typeof window!=="undefined"&&qrPreview.qr?window.location.origin+"/pay/"+qrPreview.qr.public_token:"QuickPay"} size={260} level="H" includeMargin/></div>
        <p>{qrPreview.description}</p>
        <div className="qp-qr-actions">
          <button className="qp-secondary-button" onClick={()=>{const url=window.location.origin+"/pay/"+qrPreview.qr?.public_token;void navigator.clipboard.writeText(url).then(()=>setNotice("QR link copied."));}}><ArrowDownToLine size={16}/> Copy QR link</button>
          <button className="qp-secondary-button" onClick={()=>void downloadQrPng()}><ArrowDownToLine size={16}/> Download PNG</button>
          <button className="qp-secondary-button" onClick={()=>{const svg=document.querySelector(".qp-qr-canvas svg");if(!svg)return;const data=new XMLSerializer().serializeToString(svg);const url=URL.createObjectURL(new Blob([data],{type:"image/svg+xml;charset=utf-8"}));const anchor=document.createElement("a");anchor.href=url;anchor.download="quickpay-"+qrPreview.display_name.toLowerCase().replace(/[^a-z0-9]+/g,"-")+"-qr.svg";anchor.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);}}><ArrowDownToLine size={16}/> SVG</button>
          <button className="qp-secondary-button" onClick={printQr}><Printer size={16}/> Print QR</button>
        </div>
        <small>QuickPay test environment · no live payments are processed.</small>
      </section></div>}

      {commandOpen && <div className="qp-command-backdrop" role="presentation" onClick={()=>setCommandOpen(false)}><section className="qp-command-palette" role="dialog" aria-modal="true" aria-label="Quick navigation" onClick={event=>event.stopPropagation()}>
        <div className="qp-command-input"><Search size={19}/><input ref={commandInputRef} value={commandQuery} onChange={event=>setCommandQuery(event.target.value)} placeholder="Where would you like to go?" aria-label="Search workspace sections"/><kbd>ESC</kbd></div>
        <div className="qp-command-results"><span className="qp-command-caption">WORKSPACE SECTIONS</span>
          {visibleTabs.filter(item=>`${item.label} ${item.id}`.toLowerCase().includes(commandQuery.trim().toLowerCase())).map(item=><button type="button" key={item.id} onClick={()=>{navigateTab(item.id);setCommandOpen(false);setQrPreview(null);}}>
            <span className="qp-command-result-icon"><item.icon size={17}/></span><strong>{item.label}</strong><small>{navGroups.find(group=>group.items.some(nav=>nav.id===item.id))?.label}</small><ArrowUpRight size={15}/>
          </button>)}
          {!visibleTabs.some(item=>`${item.label} ${item.id}`.toLowerCase().includes(commandQuery.trim().toLowerCase())) && <p className="qp-command-empty">No matching section. Try payments, team, products or reports.</p>}
        </div>
        <footer><span>TYPE TO FILTER</span><span><kbd>ESC</kbd> CLOSE</span><span><kbd>CTRL</kbd><kbd>K</kbd> OPEN</span></footer>
      </section></div>}
    </main>
  );
}
