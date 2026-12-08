import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { ArrowDown, ArrowUp, BarChart3, CheckCircle2, Clock, Download, FileText, HandCoins, History, Loader2, RotateCcw, Settings, Wallet, XCircle } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import ExportMenu from "@/components/ExportMenu";
import SearchBox from "@/components/admin/SearchBox";
import TablePagination from "@/components/admin/TablePagination";
import { fundingApi } from "@/api/npsiFundingApi";
import { useAuth } from "@/lib/AuthContext";
import { isSuperAdmin } from "@/lib/admin-access";
import { dateTime, fundingCopy, monthLabel, MONTHS, rupees } from "@/lib/funding-copy";
import { API } from "@/api/endpoints";
import { API_BASE_URL } from "@/api/apiBaseUrl";
import { useLang } from "@/lib/i18n";

// Admin → NPSI Funding (super admin only): the Core Team's monthly contributions. Sub-pages: Dashboard, All
// Contributions, Pending Verification, Approved, Rejected, Monthly Reports, Settings and the Audit Log. Payment status
// (what the gateway says) and approval (the admin's decision) are shown apart.
const COPY = {
  en: {
    title: "NPSI Funding",
    sub: "Core Team members' monthly contributions (₹500 / ₹1,000): verify, approve or reject, refund, and report.",
    views: { dashboard: "Dashboard", all: "All Contributions", pending: "Pending Verification", approved: "Approved Payments", rejected: "Rejected Payments", reports: "Monthly Reports", settings: "Funding Settings", audit: "Audit Log" },
    year: "Year",
    month: "Month",
    amount: "Amount",
    any: "All",
    kind: "Type",
    paymentFilter: "Payment status",
    searchPh: "Search name, mobile, email, member / family ID, reference, gateway ID…",
    total: (n, amount) => `${n} ${n === 1 ? "record" : "records"} · ${amount}`,
    empty: "No payments in this view.",
    thMember: "Member",
    thIds: "Member / Family ID",
    thPeriod: "Month",
    thAmount: "Amount",
    thGateway: "Gateway transaction ID",
    thPayment: "Payment status",
    thApproval: "Approval status",
    thPaidAt: "Paid on",
    thActions: "Actions",
    view: "View",
    approve: "Approve",
    reject: "Reject",
    rejectTitle: "Reject this payment",
    rejectReason: "Reason for rejection (sent to the member)",
    rejectNeedsReason: "Enter the reason for rejecting this payment.",
    confirmReject: "Reject payment",
    detailTitle: "Payment details",
    reference: "Reference",
    orderId: "Gateway order ID",
    paymentId: "Gateway payment ID",
    method: "Method",
    created: "Started",
    reviewed: "Reviewed",
    failure: "Failure",
    remarks: "Remarks",
    refunded: "Refunded",
    adjustTitle: "Refund or reversal",
    adjustType: "Type",
    adjustTypes: { REFUND: "Refund (through the gateway)", REVERSAL: "Reversal (record only, e.g. chargeback)" },
    adjustAmount: (left) => `Amount (₹, up to ${left}; empty = all)`,
    adjustReason: "Reason",
    adjustSave: "Record",
    reconcileTitle: "Check with the gateway",
    reconcileHint: "For a payment still marked Started: enter its Razorpay payment ID (pay_…) to check and record it.",
    reconcile: "Check",
    receipt: "Receipt",
    auditTitle: "Audit log",
    historyTitle: "Member's history",
    adjustmentsTitle: "Refunds / reversals",
    close: "Close",
    saved: "Saved.",
    cards: {
      approved: "Approved collections",
      net: "Net (after refunds)",
      pending: "Pending verification",
      rejected: "Rejected",
      refunded: "Refunded / reversed",
      thisMonth: "This month",
    },
    payments: (n) => `${n} ${n === 1 ? "payment" : "payments"}`,
    byAmount: "Amount-wise",
    monthly: "Month by month",
    recent: "Recent payments",
    openPending: "Open pending verification",
    reportsTitle: (year) => `Report ${year}`,
    downloadPdf: "Download PDF report",
    memberWise: "Member-wise history",
    thMonth: "Month",
    thApprovedN: "Approved",
    thApprovedAmt: "Approved ₹",
    thPendingN: "Pending",
    thPendingAmt: "Pending ₹",
    thRejectedN: "Rejected",
    thRefunded: "Refunded ₹",
    thNet: "Net ₹",
    totalRow: "Total",
    thMonths: "Months approved",
    stateMarks: { APPROVED: "✓", PENDING: "…", REJECTED: "✗", REFUNDED: "R", NOT_PAID: "–" },
    legend: "✓ approved · … awaiting approval · ✗ rejected · R refunded · – not paid",
    settings: {
      enabled: "Accept contributions",
      amounts: "Amounts offered",
      eligibility: "Who may pay",
      eligibilities: { CORE_TEAM: "NPSI Core Team members only", ALL_MEMBERS: "Every registered family member" },
      purpose: "Purpose (on receipts)",
      receiptNote: "Note on receipts",
      save: "Save settings",
      gateway: "Payment gateway",
      gatewayNone: "Not configured — no online payment in production. Add RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET on the server.",
      gatewaySimulated: "Simulated (development / test server, no money).",
      gatewayRazorpay: (key, test) => `Razorpay ${test ? "TEST mode" : "LIVE"} · key ${key}`,
      webhook: (ok) => (ok ? "Webhook secret set." : "Webhook secret not set: payments are still verified when the member returns, but closed browsers are only picked up by the webhook."),
      webhookUrl: "Webhook URL (Razorpay → Webhooks; events payment.captured, payment.failed, refund.processed):",
    },
    audit: { when: "When", action: "Action", actor: "By", change: "Change", remarks: "Remarks", payment: "Payment" },
  },
  hi: {
    title: "एनपीएसआई फंडिंग",
    sub: "कोर टीम सदस्यों का मासिक योगदान (₹500 / ₹1,000): सत्यापन, स्वीकृति या अस्वीकृति, रिफंड और रिपोर्ट।",
    views: { dashboard: "डैशबोर्ड", all: "सभी योगदान", pending: "सत्यापन बाकी", approved: "स्वीकृत भुगतान", rejected: "अस्वीकृत भुगतान", reports: "मासिक रिपोर्ट", settings: "फंडिंग सेटिंग्स", audit: "ऑडिट लॉग" },
    year: "वर्ष",
    month: "महीना",
    amount: "राशि",
    any: "सभी",
    kind: "प्रकार",
    paymentFilter: "भुगतान स्थिति",
    searchPh: "नाम, मोबाइल, ईमेल, सदस्य / परिवार आईडी, संदर्भ, गेटवे आईडी खोजें…",
    total: (n, amount) => `${n} रिकॉर्ड · ${amount}`,
    empty: "इस दृश्य में कोई भुगतान नहीं।",
    thMember: "सदस्य",
    thIds: "सदस्य / परिवार आईडी",
    thPeriod: "महीना",
    thAmount: "राशि",
    thGateway: "गेटवे ट्रांज़ैक्शन आईडी",
    thPayment: "भुगतान स्थिति",
    thApproval: "स्वीकृति स्थिति",
    thPaidAt: "भुगतान तिथि",
    thActions: "कार्रवाई",
    view: "देखें",
    approve: "स्वीकृत करें",
    reject: "अस्वीकृत करें",
    rejectTitle: "यह भुगतान अस्वीकृत करें",
    rejectReason: "अस्वीकृति का कारण (सदस्य को भेजा जाएगा)",
    rejectNeedsReason: "अस्वीकृति का कारण लिखें।",
    confirmReject: "भुगतान अस्वीकृत करें",
    detailTitle: "भुगतान विवरण",
    reference: "संदर्भ",
    orderId: "गेटवे ऑर्डर आईडी",
    paymentId: "गेटवे भुगतान आईडी",
    method: "माध्यम",
    created: "शुरू हुआ",
    reviewed: "समीक्षा",
    failure: "विफलता",
    remarks: "टिप्पणी",
    refunded: "वापस",
    adjustTitle: "रिफंड या रिवर्सल",
    adjustType: "प्रकार",
    adjustTypes: { REFUND: "रिफंड (गेटवे से)", REVERSAL: "रिवर्सल (केवल रिकॉर्ड, जैसे चार्जबैक)" },
    adjustAmount: (left) => `राशि (₹, अधिकतम ${left}; खाली = पूरी)`,
    adjustReason: "कारण",
    adjustSave: "दर्ज करें",
    reconcileTitle: "गेटवे से जाँचें",
    reconcileHint: "जो भुगतान अभी 'शुरू हुआ' है: उसकी Razorpay भुगतान आईडी (pay_…) डालें, जाँच कर दर्ज होगा।",
    reconcile: "जाँचें",
    receipt: "रसीद",
    auditTitle: "ऑडिट लॉग",
    historyTitle: "सदस्य का इतिहास",
    adjustmentsTitle: "रिफंड / रिवर्सल",
    close: "बंद करें",
    saved: "सहेजा गया।",
    cards: {
      approved: "स्वीकृत संग्रह",
      net: "शुद्ध (रिफंड के बाद)",
      pending: "सत्यापन बाकी",
      rejected: "अस्वीकृत",
      refunded: "रिफंड / रिवर्सल",
      thisMonth: "इस महीने",
    },
    payments: (n) => `${n} भुगतान`,
    byAmount: "राशि अनुसार",
    monthly: "महीनेवार",
    recent: "हाल के भुगतान",
    openPending: "सत्यापन बाकी खोलें",
    reportsTitle: (year) => `रिपोर्ट ${year}`,
    downloadPdf: "PDF रिपोर्ट डाउनलोड करें",
    memberWise: "सदस्यवार इतिहास",
    thMonth: "महीना",
    thApprovedN: "स्वीकृत",
    thApprovedAmt: "स्वीकृत ₹",
    thPendingN: "बाकी",
    thPendingAmt: "बाकी ₹",
    thRejectedN: "अस्वीकृत",
    thRefunded: "रिफंड ₹",
    thNet: "शुद्ध ₹",
    totalRow: "कुल",
    thMonths: "स्वीकृत महीने",
    stateMarks: { APPROVED: "✓", PENDING: "…", REJECTED: "✗", REFUNDED: "R", NOT_PAID: "–" },
    legend: "✓ स्वीकृत · … स्वीकृति बाकी · ✗ अस्वीकृत · R वापस · – भुगतान नहीं",
    settings: {
      enabled: "योगदान स्वीकार करें",
      amounts: "उपलब्ध राशियाँ",
      eligibility: "कौन भुगतान कर सकता है",
      eligibilities: { CORE_TEAM: "केवल एनपीएसआई कोर टीम सदस्य", ALL_MEMBERS: "हर पंजीकृत परिवार सदस्य" },
      purpose: "उद्देश्य (रसीद पर)",
      receiptNote: "रसीद पर संदेश",
      save: "सेटिंग्स सहेजें",
      gateway: "पेमेंट गेटवे",
      gatewayNone: "सेट नहीं — प्रोडक्शन में ऑनलाइन भुगतान नहीं। सर्वर पर RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET और RAZORPAY_WEBHOOK_SECRET जोड़ें।",
      gatewaySimulated: "सिम्युलेटेड (डेवलपमेंट / टेस्ट सर्वर, कोई पैसा नहीं)।",
      gatewayRazorpay: (key, test) => `Razorpay ${test ? "टेस्ट मोड" : "लाइव"} · की ${key}`,
      webhook: (ok) => (ok ? "वेबहुक सीक्रेट सेट है।" : "वेबहुक सीक्रेट सेट नहीं: सदस्य के लौटने पर भुगतान फिर भी जाँचे जाते हैं, पर बंद ब्राउज़र वाले भुगतान केवल वेबहुक से मिलते हैं।"),
      webhookUrl: "वेबहुक URL (Razorpay → Webhooks; इवेंट payment.captured, payment.failed, refund.processed):",
    },
    audit: { when: "कब", action: "कार्रवाई", actor: "किसने", change: "बदलाव", remarks: "टिप्पणी", payment: "भुगतान" },
  },
};

const VIEWS = ["dashboard", "all", "pending", "approved", "rejected", "reports", "settings", "audit"];
const VIEW_ICONS = { dashboard: BarChart3, all: Wallet, pending: Clock, approved: CheckCircle2, rejected: XCircle, reports: FileText, settings: Settings, audit: History };
const PRESETS = { all: {}, pending: { approval: "PENDING", payment: "PAID" }, approved: { approval: "APPROVED" }, rejected: { approval: "REJECTED" } };
const STATUS_TONE = {
  PAID: "bg-emerald-100 text-emerald-800",
  CREATED: "bg-muted text-foreground",
  FAILED: "bg-red-100 text-red-800",
  ABANDONED: "bg-muted text-muted-foreground",
  REFUNDED: "bg-sky-100 text-sky-800",
  PARTIALLY_REFUNDED: "bg-sky-100 text-sky-800",
  PENDING: "bg-amber-100 text-amber-800",
  APPROVED: "bg-emerald-100 text-emerald-800",
  REJECTED: "bg-red-100 text-red-800",
  NOT_REQUIRED: "bg-muted text-muted-foreground",
};
const select = "h-10 rounded-xl border border-border bg-card px-3 text-sm outline-none focus:border-maroon";
const smallButton = "inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-xs font-semibold hover:bg-muted disabled:opacity-50";
const signed = (amount) => (amount < 0 ? `−${rupees(-amount)}` : rupees(amount));

function Badge({ value, label }) {
  return <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_TONE[value] || "bg-muted"}`}>{label}</span>;
}

export default function AdminNpsiFunding() {
  const { user } = useAuth();
  const { lang } = useLang();
  const { view: param } = useParams();
  const view = VIEWS.includes(param) ? param : "dashboard";
  const t = COPY[lang] || COPY.en;
  if (!isSuperAdmin(user)) return <Navigate to="/admin" replace />;
  const Icon = VIEW_ICONS[view];
  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 font-display text-3xl font-semibold text-maroon">
          <HandCoins className="h-7 w-7 text-gold-dark" aria-hidden="true" /> {t.title}
        </h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{t.sub}</p>
      </div>
      <nav aria-label={t.title} className="flex gap-2 overflow-x-auto pb-1" data-testid="funding-tabs">
        {VIEWS.map((key) => {
          const TabIcon = VIEW_ICONS[key];
          const active = key === view;
          return (
            <Link
              key={key}
              to={key === "dashboard" ? "/admin/npsi-funding" : `/admin/npsi-funding/${key}`}
              aria-current={active ? "page" : undefined}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold ${active ? "border-maroon bg-maroon text-cream" : "border-border bg-card hover:bg-muted"}`}
            >
              <TabIcon className="h-4 w-4" aria-hidden="true" /> {t.views[key]}
            </Link>
          );
        })}
      </nav>
      <h2 className="sr-only flex items-center gap-2"><Icon className="h-5 w-5" />{t.views[view]}</h2>
      {view === "dashboard" && <DashboardView t={t} lang={lang} />}
      {PRESETS[view] && <PaymentsView key={view} preset={PRESETS[view]} view={view} t={t} lang={lang} />}
      {view === "reports" && <ReportsView t={t} lang={lang} />}
      {view === "settings" && <SettingsView t={t} lang={lang} />}
      {view === "audit" && <AuditView t={t} lang={lang} />}
    </div>
  );
}

const currentYear = () => new Date().getFullYear();
const yearOptions = () => Array.from({ length: 4 }, (_, i) => currentYear() - i);

function useLoad(load, deps) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const reload = useCallback(() => {
    setError("");
    return load()
      .then(setData)
      .catch((cause) => setError(cause.message || String(cause)));
  }, deps);
  useEffect(() => {
    reload();
  }, [reload]);
  return { data, error, reload, setError };
}

// ---- Dashboard ------------------------------------------------------------------------------------------------------

function DashboardView({ t, lang }) {
  const [year, setYear] = useState(currentYear());
  const { data, error } = useLoad(() => fundingApi.admin.dashboard(year), [year]);
  const f = fundingCopy[lang] || fundingCopy.en;
  if (!data) return error ? <p role="alert" className="text-sm text-destructive">{error}</p> : <Loader2 className="h-6 w-6 animate-spin text-maroon" />;
  const max = Math.max(1, ...data.months.map((m) => m.approvedAmount + m.pendingAmount));
  const cards = [
    [t.cards.approved, rupees(data.total.approvedAmount), t.payments(data.total.approvedCount), CheckCircle2],
    [t.cards.net, rupees(data.total.netAmount), `${t.cards.refunded}: ${rupees(data.total.refundedAmount)}`, Wallet],
    [t.cards.pending, rupees(data.pendingVerification.amount), t.payments(data.pendingVerification.count), Clock],
    [t.cards.rejected, rupees(data.total.rejectedAmount), t.payments(data.total.rejectedCount), XCircle],
    ...(data.thisMonth ? [[`${t.cards.thisMonth} (${monthLabel(data.currentPeriod.month, null, lang)})`, rupees(data.thisMonth.approvedAmount), t.payments(data.thisMonth.approvedCount), HandCoins]] : []),
  ];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <YearSelect t={t} value={year} onChange={setYear} />
        {data.pendingVerification.count > 0 && (
          <Link to="/admin/npsi-funding/pending" className="rounded-full bg-maroon px-4 py-2 text-sm font-semibold text-cream">{t.openPending} ({data.pendingVerification.count})</Link>
        )}
      </div>
      {data.settings.gateway?.testMode && <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">{f.testMode}</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5" data-testid="funding-cards">
        {cards.map(([label, value, note, CardIcon]) => (
          <div key={label} className="premium-card p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground"><CardIcon className="h-4 w-4" aria-hidden="true" />{label}</p>
            <p className="mt-2 font-display text-2xl font-semibold text-maroon tabular-nums">{value}</p>
            <p className="text-xs text-muted-foreground">{note}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="premium-card p-4 lg:col-span-2">
          <h3 className="font-semibold">{t.monthly} · {data.year}</h3>
          <ul className="mt-3 space-y-1.5">
            {data.months.map((m) => (
              <li key={m.month} className="grid grid-cols-[3.5rem_1fr_6rem] items-center gap-2 text-xs">
                <span>{monthLabel(m.month, null, lang).slice(0, 3)}</span>
                <span className="flex h-3 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                  <span className="bg-emerald-600" style={{ width: `${(m.approvedAmount / max) * 100}%` }} />
                  <span className="bg-amber-400" style={{ width: `${(m.pendingAmount / max) * 100}%` }} />
                </span>
                <span className="text-right tabular-nums">{rupees(m.approvedAmount)}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="premium-card p-4">
          <h3 className="font-semibold">{t.byAmount}</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {Object.entries(data.total.byAmount).map(([amount, bucket]) => (
              <li key={amount} className="flex justify-between"><span>{rupees(amount)} × {bucket.count}</span><span className="font-semibold tabular-nums">{rupees(bucket.amount)}</span></li>
            ))}
          </ul>
          <h3 className="mt-5 font-semibold">{t.recent}</h3>
          <ul className="mt-2 space-y-2 text-sm">
            {data.recent.map((row) => (
              <li key={row.id} className="flex justify-between gap-2">
                <span className="truncate">{row.memberName} · {monthLabel(row.periodMonth, row.periodYear, lang)}</span>
                <Badge value={row.approvalStatus} label={rupees(row.amount)} />
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

function YearSelect({ t, value, onChange, withAll = false }) {
  return (
    <select aria-label={t.year} className={select} value={value} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : "")}>
      {withAll && <option value="">{t.year}: {t.any}</option>}
      {yearOptions().map((year) => <option key={year} value={year}>{t.year}: {year}</option>)}
    </select>
  );
}

// ---- Payment tables --------------------------------------------------------------------------------------------------

function PaymentsView({ preset, view, t, lang }) {
  const f = fundingCopy[lang] || fundingCopy.en;
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [year, setYear] = useState("");
  const [month, setMonth] = useState("");
  const [amount, setAmount] = useState("");
  const [payment, setPayment] = useState("ALL");
  const [kind, setKind] = useState("PAYMENT");
  const [sort, setSort] = useState({ field: view === "pending" ? "paidAt" : "createdAt", direction: view === "pending" ? "asc" : "desc" });
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [busy, setBusy] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => { setQ(search.trim()); setPage(1); }, 300);
    return () => clearTimeout(timer);
  }, [search]);
  const filters = useMemo(
    () => ({ ...preset, ...(view === "all" ? { payment, kind } : {}), q, year, month, amount, sort: sort.field, direction: sort.direction }),
    [preset, view, payment, kind, q, year, month, amount, sort],
  );
  const { data, error, reload, setError } = useLoad(() => fundingApi.admin.payments({ ...filters, page, pageSize: 25 }), [filters, page]);
  const loadAll = async () => {
    const rows = [];
    for (let p = 1; p < 100; p += 1) {
      const chunk = await fundingApi.admin.payments({ ...filters, page: p, pageSize: 500 });
      rows.push(...chunk.rows);
      if (rows.length >= chunk.total || !chunk.rows.length) break;
    }
    return rows.map((row) => ({
      ...row,
      period: monthLabel(row.periodMonth, row.periodYear, "en"),
      paymentLabel: f.paymentStatus[row.paymentStatus] || row.paymentStatus,
      approvalLabel: f.approvalStatus[row.approvalStatus] || row.approvalStatus,
      paidOn: row.paidAt ? dateTime(row.paidAt, "en") : "",
    }));
  };
  const exportColumns = [
    { key: "reference", label: t.reference },
    { key: "memberName", label: t.thMember },
    { key: "membershipId", label: "Member ID" },
    { key: "familyId", label: "Family ID" },
    { key: "memberMobile", label: "Mobile" },
    { key: "period", label: t.thPeriod },
    { key: "amount", label: t.thAmount },
    { key: "refundedAmount", label: t.refunded },
    { key: "gatewayPaymentId", label: t.thGateway },
    { key: "paymentLabel", label: t.thPayment },
    { key: "approvalLabel", label: t.thApproval },
    { key: "rejectionReason", label: f.reason },
    { key: "paidOn", label: t.thPaidAt },
  ];
  const quickApprove = async (row) => {
    setBusy(row.id);
    try { await fundingApi.admin.review(row.id, { decision: "APPROVED", lang }); await reload(); } catch (cause) { setError(cause.message); } finally { setBusy(""); }
  };
  const sortBy = (field) => setSort((current) => ({ field, direction: current.field === field && current.direction === "desc" ? "asc" : "desc" }));
  const header = (field, label, className = "") => (
    <th className={`px-3 py-3 ${className}`} aria-sort={sort.field === field ? (sort.direction === "asc" ? "ascending" : "descending") : "none"}>
      <button type="button" className="inline-flex items-center gap-1 uppercase" onClick={() => sortBy(field)}>
        {label}{sort.field === field && (sort.direction === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
      </button>
    </th>
  );
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-[240px] flex-1"><SearchBox value={search} onChange={setSearch} placeholder={t.searchPh} /></div>
        <YearSelect t={t} value={year} onChange={(v) => { setYear(v); setPage(1); }} withAll />
        <select aria-label={t.month} className={select} value={month} onChange={(e) => { setMonth(e.target.value); setPage(1); }}>
          <option value="">{t.month}: {t.any}</option>
          {(MONTHS[lang] || MONTHS.en).map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
        </select>
        <select aria-label={t.amount} className={select} value={amount} onChange={(e) => { setAmount(e.target.value); setPage(1); }}>
          <option value="">{t.amount}: {t.any}</option>
          <option value="500">₹500</option>
          <option value="1000">₹1,000</option>
        </select>
        {view === "all" && (
          <>
            <select aria-label={t.paymentFilter} className={select} value={payment} onChange={(e) => { setPayment(e.target.value); setPage(1); }}>
              <option value="ALL">{t.paymentFilter}: {t.any}</option>
              {Object.entries(f.paymentStatus).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
            <select aria-label={t.kind} className={select} value={kind} onChange={(e) => { setKind(e.target.value); setPage(1); }}>
              <option value="ALL">{t.kind}: {t.any}</option>
              {Object.entries(f.kinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </>
        )}
        <ExportMenu filename={`npsi-funding-${view}`} title={`${t.title} — ${t.views[view]}`} columns={exportColumns} loadRows={loadAll} />
      </div>
      {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
      {data && <p role="status" className="text-sm text-muted-foreground">{t.total(data.total, signed(data.totalAmount))}</p>}
      <div className="overflow-x-auto rounded-2xl border border-gold/30 bg-card">
        <table aria-label={t.views[view]} className="w-full min-w-[1100px] text-left text-sm">
          <thead className="border-b border-border bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              {header("memberName", t.thMember)}
              <th className="px-3 py-3">{t.thIds}</th>
              {header("period", t.thPeriod)}
              {header("amount", t.thAmount, "text-right")}
              <th className="px-3 py-3">{t.thGateway}</th>
              <th className="px-3 py-3">{t.thPayment}</th>
              <th className="px-3 py-3">{t.thApproval}</th>
              {header("paidAt", t.thPaidAt)}
              <th className="px-3 py-3">{t.thActions}</th>
            </tr>
          </thead>
          <tbody>
            {!data && !error && <tr><td colSpan={9} className="px-4 py-10 text-center"><Loader2 className="mx-auto h-6 w-6 animate-spin text-maroon" /></td></tr>}
            {data?.rows.length === 0 && <tr><td colSpan={9} className="px-4 py-10 text-center text-muted-foreground">{t.empty}</td></tr>}
            {data?.rows.map((row) => (
              <tr key={row.id} data-testid="funding-row" className="border-b border-border last:border-0 hover:bg-muted/30">
                <td className="px-3 py-3">
                  <div className="font-semibold">{row.memberName}</div>
                  <div className="font-mono text-[11px] text-muted-foreground">{row.reference}{row.memberMobile ? ` · ${row.memberMobile}` : ""}</div>
                </td>
                <td className="px-3 py-3 font-mono text-[12px]">{row.membershipId || "—"}<div className="text-muted-foreground">{row.familyId || "—"}</div></td>
                <td className="px-3 py-3">{monthLabel(row.periodMonth, row.periodYear, lang)}</td>
                <td className="px-3 py-3 text-right font-semibold tabular-nums">{signed(row.amount)}{row.refundedAmount > 0 && <div className="text-[11px] font-normal text-sky-700">{t.refunded} {rupees(row.refundedAmount)}</div>}</td>
                <td className="px-3 py-3 font-mono text-[11px]">{row.gatewayPaymentId || row.gatewayRefundId || "—"}</td>
                <td className="px-3 py-3"><Badge value={row.paymentStatus} label={f.paymentStatus[row.paymentStatus] || row.paymentStatus} /></td>
                <td className="px-3 py-3"><Badge value={row.approvalStatus} label={f.approvalStatus[row.approvalStatus] || row.approvalStatus} />{row.rejectionReason && <div className="mt-1 max-w-[14rem] text-[11px] text-muted-foreground">{row.rejectionReason}</div>}</td>
                <td className="px-3 py-3 text-xs text-muted-foreground">{dateTime(row.paidAt, lang)}</td>
                <td className="px-3 py-3">
                  <div className="flex flex-wrap gap-1.5">
                    <button type="button" className={smallButton} onClick={() => setOpenId(row.id)}>{t.view}</button>
                    {row.kind === "PAYMENT" && row.paymentStatus === "PAID" && row.approvalStatus === "PENDING" && (
                      <>
                        <button type="button" className={`${smallButton} border-emerald-600 text-emerald-700`} disabled={busy === row.id} onClick={() => quickApprove(row)}>{t.approve}</button>
                        <button type="button" className={`${smallButton} border-red-600 text-red-700`} onClick={() => setRejecting(row)}>{t.reject}</button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data && <TablePagination page={page} totalPages={totalPages} totalItems={data.total} pageSize={data.pageSize} onPageChange={setPage} />}
      {openId && <PaymentDialog id={openId} t={t} lang={lang} onClose={() => setOpenId(null)} onChanged={reload} />}
      {rejecting && <RejectDialog row={rejecting} t={t} lang={lang} onClose={() => setRejecting(null)} onDone={() => { setRejecting(null); reload(); }} />}
    </div>
  );
}

function RejectDialog({ row, t, lang, onClose, onDone }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    if (!reason.trim()) return setError(t.rejectNeedsReason);
    setBusy(true);
    try { await fundingApi.admin.review(row.id, { decision: "REJECTED", reason: reason.trim(), lang }); onDone(); } catch (cause) { setError(cause.message); } finally { setBusy(false); }
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogTitle>{t.rejectTitle}</DialogTitle>
        <DialogDescription>{row.memberName} · {rupees(row.amount)} · {monthLabel(row.periodMonth, row.periodYear, lang)}</DialogDescription>
        <form onSubmit={submit} className="space-y-3" noValidate>
          <label className="block text-sm font-medium" htmlFor="funding-reject-reason">{t.rejectReason} *</label>
          <textarea id="funding-reject-reason" className="min-h-24 w-full rounded-xl border border-border bg-card p-3 text-sm" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className={smallButton} onClick={onClose}>{t.close}</button>
            <button type="submit" disabled={busy} className="rounded-full bg-red-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{t.confirmReject}</button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PaymentDialog({ id, t, lang, onClose, onChanged }) {
  const f = fundingCopy[lang] || fundingCopy.en;
  const { data, error, reload, setError } = useLoad(() => fundingApi.admin.payment(id), [id]);
  const [rejecting, setRejecting] = useState(false);
  const [adjust, setAdjust] = useState({ type: "REFUND", amount: "", reason: "" });
  const [gatewayPaymentId, setGatewayPaymentId] = useState("");
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const act = async (key, work) => {
    setBusy(key); setError(""); setNotice("");
    try { await work(); await reload(); onChanged(); setNotice(t.saved); } catch (cause) { setError(cause.message); } finally { setBusy(""); }
  };
  const p = data?.payment;
  const left = p ? p.amount - p.refundedAmount : 0;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogTitle>{t.detailTitle}</DialogTitle>
        <DialogDescription>{p ? `${p.reference} · ${p.memberName}` : ""}</DialogDescription>
        {!data && !error && <Loader2 className="h-6 w-6 animate-spin text-maroon" />}
        {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
        {notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}
        {p && (
          <div className="space-y-5 text-sm">
            <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-2" data-testid="funding-detail">
              {[
                [t.thMember, p.memberName],
                ["Member ID / Family ID", `${p.membershipId || "—"} / ${p.familyId || "—"}`],
                ["Mobile / Email", `${p.memberMobile || "—"} / ${p.memberEmail || "—"}`],
                [t.thPeriod, monthLabel(p.periodMonth, p.periodYear, lang)],
                [t.thAmount, `${signed(p.amount)}${p.refundedAmount ? ` (${t.refunded} ${rupees(p.refundedAmount)})` : ""}`],
                [t.thPayment, f.paymentStatus[p.paymentStatus] || p.paymentStatus],
                [t.thApproval, f.approvalStatus[p.approvalStatus] || p.approvalStatus],
                [t.orderId, p.gatewayOrderId || "—"],
                [t.paymentId, p.gatewayPaymentId || p.gatewayRefundId || "—"],
                [t.method, p.paymentMethod || "—"],
                [t.created, dateTime(p.createdAt, lang)],
                [t.thPaidAt, dateTime(p.paidAt, lang)],
                [t.reviewed, dateTime(p.reviewedAt, lang)],
                ...(p.failureReason ? [[t.failure, p.failureReason]] : []),
                ...(p.rejectionReason ? [[f.reason, p.rejectionReason]] : []),
                ...(p.adminRemarks ? [[t.remarks, p.adminRemarks]] : []),
              ].map(([label, value]) => (
                <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="break-words font-medium">{value}</dd></div>
              ))}
            </dl>
            <div className="flex flex-wrap gap-2">
              {p.kind === "PAYMENT" && p.paymentStatus === "PAID" && p.approvalStatus === "PENDING" && (
                <button type="button" disabled={Boolean(busy)} className="rounded-full bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60" onClick={() => act("approve", () => fundingApi.admin.review(p.id, { decision: "APPROVED", lang }))}>
                  {t.approve}
                </button>
              )}
              {p.kind === "PAYMENT" && ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"].includes(p.paymentStatus) && ["PENDING", "APPROVED"].includes(p.approvalStatus) && (
                <button type="button" className="rounded-full border border-red-700 px-4 py-2 text-sm font-semibold text-red-700" onClick={() => setRejecting(true)}>{t.reject}</button>
              )}
              {p.receiptAvailable && (
                <button type="button" className="inline-flex items-center gap-1 rounded-full border border-border px-4 py-2 text-sm font-semibold" onClick={() => fundingApi.admin.receipt(p.id, p.reference).catch((cause) => setError(cause.message))}>
                  <Download className="h-4 w-4" aria-hidden="true" />{t.receipt}
                </button>
              )}
            </div>
            {p.kind === "PAYMENT" && ["PAID", "PARTIALLY_REFUNDED"].includes(p.paymentStatus) && (
              <form
                className="space-y-2 rounded-xl border border-border p-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  act("adjust", () => fundingApi.admin.adjust(p.id, { type: adjust.type, reason: adjust.reason, ...(adjust.amount ? { amount: Number(adjust.amount) } : {}) }));
                }}
              >
                <h3 className="flex items-center gap-1.5 font-semibold"><RotateCcw className="h-4 w-4" aria-hidden="true" />{t.adjustTitle}</h3>
                <div className="grid gap-2 sm:grid-cols-3">
                  <select aria-label={t.adjustType} className={select} value={adjust.type} onChange={(e) => setAdjust({ ...adjust, type: e.target.value })}>
                    {Object.entries(t.adjustTypes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                  </select>
                  <input aria-label={t.adjustAmount(left)} placeholder={t.adjustAmount(left)} inputMode="numeric" className={select} value={adjust.amount} onChange={(e) => setAdjust({ ...adjust, amount: e.target.value.replace(/\D/g, "") })} />
                  <input aria-label={t.adjustReason} placeholder={`${t.adjustReason} *`} className={select} maxLength={500} value={adjust.reason} onChange={(e) => setAdjust({ ...adjust, reason: e.target.value })} />
                </div>
                <button type="submit" disabled={Boolean(busy)} className={smallButton}>{t.adjustSave}</button>
              </form>
            )}
            {p.kind === "PAYMENT" && p.paymentStatus === "CREATED" && (
              <form className="space-y-2 rounded-xl border border-border p-3" onSubmit={(event) => { event.preventDefault(); act("reconcile", () => fundingApi.admin.reconcile(p.id, gatewayPaymentId.trim())); }}>
                <h3 className="font-semibold">{t.reconcileTitle}</h3>
                <p className="text-xs text-muted-foreground">{t.reconcileHint}</p>
                <div className="flex gap-2">
                  <input aria-label={t.paymentId} className={`${select} flex-1`} placeholder="pay_…" value={gatewayPaymentId} onChange={(e) => setGatewayPaymentId(e.target.value)} />
                  <button type="submit" disabled={!gatewayPaymentId.trim() || Boolean(busy)} className={smallButton}>{t.reconcile}</button>
                </div>
              </form>
            )}
            {data.adjustments.length > 0 && (
              <section>
                <h3 className="font-semibold">{t.adjustmentsTitle}</h3>
                <ul className="mt-1 space-y-1">
                  {data.adjustments.map((row) => (
                    <li key={row.id} className="flex flex-wrap justify-between gap-2 rounded-lg bg-muted/40 px-3 py-1.5"><span>{f.kinds[row.kind]} · {row.reference} · {row.adminRemarks}</span><span className="font-semibold">{signed(row.amount)}</span></li>
                  ))}
                </ul>
              </section>
            )}
            <section>
              <h3 className="font-semibold">{t.auditTitle}</h3>
              <ol className="mt-1 space-y-1 text-xs" data-testid="funding-audit">
                {data.auditLogs.map((log) => (
                  <li key={log.id} className="rounded-lg bg-muted/40 px-3 py-1.5">
                    <span className="font-semibold">{log.action}</span> · {log.actorType}{log.fromStatus || log.toStatus ? ` · ${log.fromStatus || "—"} → ${log.toStatus || "—"}` : ""} · {dateTime(log.createdAt, lang)}
                    {log.remarks && <span className="block text-muted-foreground">{log.remarks}</span>}
                  </li>
                ))}
              </ol>
            </section>
            <section>
              <h3 className="font-semibold">{t.historyTitle}</h3>
              <ul className="mt-1 space-y-1 text-xs">
                {data.memberHistory.map((row) => (
                  <li key={row.id} className="flex flex-wrap justify-between gap-2"><span>{monthLabel(row.periodMonth, row.periodYear, lang)} · {row.reference}</span><span>{rupees(row.amount)} · {f.paymentStatus[row.paymentStatus]} / {f.approvalStatus[row.approvalStatus]}</span></li>
                ))}
              </ul>
            </section>
          </div>
        )}
        {rejecting && p && <RejectDialog row={p} t={t} lang={lang} onClose={() => setRejecting(false)} onDone={() => { setRejecting(false); reload(); onChanged(); }} />}
      </DialogContent>
    </Dialog>
  );
}

// ---- Reports -------------------------------------------------------------------------------------------------------

function ReportsView({ t, lang }) {
  const [year, setYear] = useState(currentYear());
  const { data, error, setError } = useLoad(() => fundingApi.admin.report(year), [year]);
  const [busy, setBusy] = useState(false);
  const monthRows = data
    ? [...data.months.map((m) => ({ ...m, label: monthLabel(m.month, null, lang) })), { ...data.total, label: t.totalRow }].map((m) => ({
        label: m.label,
        approvedCount: m.approvedCount,
        approvedAmount: m.approvedAmount,
        pendingCount: m.pendingCount,
        pendingAmount: m.pendingAmount,
        rejectedCount: m.rejectedCount,
        refundedAmount: m.refundedAmount,
        netAmount: m.netAmount,
        count500: m.byAmount["500"]?.count ?? 0,
        count1000: m.byAmount["1000"]?.count ?? 0,
      }))
    : [];
  const monthColumns = [
    { key: "label", label: t.thMonth },
    { key: "approvedCount", label: t.thApprovedN },
    { key: "approvedAmount", label: t.thApprovedAmt },
    { key: "pendingCount", label: t.thPendingN },
    { key: "pendingAmount", label: t.thPendingAmt },
    { key: "rejectedCount", label: t.thRejectedN },
    { key: "refundedAmount", label: t.thRefunded },
    { key: "netAmount", label: t.thNet },
    { key: "count500", label: "₹500 ×" },
    { key: "count1000", label: "₹1,000 ×" },
  ];
  const memberRows = (data?.members || []).map((m) => ({
    name: m.name,
    membershipId: m.membershipId || "",
    familyId: m.familyId || "",
    mobile: m.mobile || "",
    ...Object.fromEntries(m.months.map((state, i) => [`m${i + 1}`, t.stateMarks[state] || state])),
    approvedMonths: m.approvedMonths,
    total: m.total,
  }));
  const memberColumns = [
    { key: "name", label: "Member" },
    { key: "membershipId", label: "Member ID" },
    { key: "familyId", label: "Family ID" },
    { key: "mobile", label: "Mobile" },
    ...MONTHS.en.map((name, i) => ({ key: `m${i + 1}`, label: name.slice(0, 3) })),
    { key: "approvedMonths", label: t.thMonths },
    { key: "total", label: t.thNet },
  ];
  const downloadPdf = async () => {
    setBusy(true);
    try { await fundingApi.admin.reportPdf(year); } catch (cause) { setError(cause.message); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <YearSelect t={t} value={year} onChange={setYear} />
        <button type="button" onClick={downloadPdf} disabled={busy || !data} className="inline-flex items-center gap-1.5 rounded-full bg-maroon px-4 py-2 text-sm font-semibold text-cream disabled:opacity-60">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" aria-hidden="true" />}{t.downloadPdf}
        </button>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {!data && !error && <Loader2 className="h-6 w-6 animate-spin text-maroon" />}
      {data && (
        <>
          <section className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-xl font-semibold">{t.reportsTitle(year)} · {t.monthly}</h3>
              <ExportMenu filename={`npsi-funding-report-${year}`} title={`${t.title} — ${t.reportsTitle(year)}`} columns={monthColumns} rows={monthRows} />
            </div>
            <div className="overflow-x-auto rounded-2xl border border-gold/30 bg-card">
              <table className="w-full min-w-[900px] text-sm" aria-label={`${t.reportsTitle(year)} · ${t.monthly}`} data-testid="funding-report-months">
                <thead className="border-b border-border bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>{monthColumns.map((col, i) => <th key={col.key} className={`px-3 py-2 ${i ? "text-right" : "text-left"}`}>{col.label}</th>)}</tr>
                </thead>
                <tbody>
                  {monthRows.map((row, index) => (
                    <tr key={row.label} className={`border-b border-border last:border-0 ${index === monthRows.length - 1 ? "bg-muted/40 font-semibold" : ""}`}>
                      {monthColumns.map((col, i) => (
                        <td key={col.key} className={`px-3 py-2 tabular-nums ${i ? "text-right" : ""}`}>{/Amount$/.test(col.key) ? rupees(row[col.key]) : row[col.key]}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-xl font-semibold">{t.memberWise}</h3>
              <ExportMenu filename={`npsi-funding-members-${year}`} title={`${t.title} — ${t.memberWise} ${year}`} columns={memberColumns} rows={memberRows} />
            </div>
            <p className="text-xs text-muted-foreground">{t.legend}</p>
            <div className="overflow-x-auto rounded-2xl border border-gold/30 bg-card">
              <table className="w-full min-w-[1000px] text-sm" aria-label={t.memberWise} data-testid="funding-report-members">
                <thead className="border-b border-border bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 text-left">{t.thMember}</th>
                    {(MONTHS[lang] || MONTHS.en).map((name) => <th key={name} className="px-1 py-2 text-center">{name.slice(0, 3)}</th>)}
                    <th className="px-3 py-2 text-right">{t.thNet}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.members.length === 0 && <tr><td colSpan={14} className="px-3 py-6 text-center text-muted-foreground">{t.empty}</td></tr>}
                  {data.members.map((m) => (
                    <tr key={m.userId} className="border-b border-border last:border-0">
                      <td className="px-3 py-2"><div className="font-semibold">{m.name}</div><div className="font-mono text-[11px] text-muted-foreground">{m.membershipId || "—"} · {m.familyId || "—"}</div></td>
                      {m.months.map((state, i) => <td key={i} className="px-1 py-2 text-center" title={state}>{t.stateMarks[state]}</td>)}
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">{rupees(m.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

// ---- Settings ------------------------------------------------------------------------------------------------------

function SettingsView({ t }) {
  const s = t.settings;
  const { data, error, setError } = useLoad(() => fundingApi.admin.settings(), []);
  const [form, setForm] = useState(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (data) setForm({ enabled: data.enabled, amounts: data.amounts, eligibility: data.eligibility, purpose: data.purpose, receiptNote: data.receiptNote }); }, [data]);
  if (!form) return error ? <p role="alert" className="text-sm text-destructive">{error}</p> : <Loader2 className="h-6 w-6 animate-spin text-maroon" />;
  const toggleAmount = (amount) => setForm((current) => ({ ...current, amounts: current.amounts.includes(amount) ? current.amounts.filter((a) => a !== amount) : [...current.amounts, amount].sort((a, b) => a - b) }));
  const save = async (event) => {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try { await fundingApi.admin.saveSettings(form); setNotice(t.saved); } catch (cause) { setError(cause.message); } finally { setBusy(false); }
  };
  const gateway = data.gateway || {};
  const webhookUrl = `${API_BASE_URL || window.location.origin}${API.npsiFunding}/webhooks/razorpay`;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form onSubmit={save} className="premium-card space-y-4 p-5" data-testid="funding-settings">
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} /> {s.enabled}
        </label>
        <fieldset>
          <legend className="text-sm font-semibold">{s.amounts}</legend>
          <div className="mt-2 flex gap-4">
            {[500, 1000].map((amount) => (
              <label key={amount} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.amounts.includes(amount)} onChange={() => toggleAmount(amount)} /> {rupees(amount)}</label>
            ))}
          </div>
        </fieldset>
        <label className="block text-sm">
          <span className="mb-1 block font-semibold">{s.eligibility}</span>
          <select className={`${select} w-full`} value={form.eligibility} onChange={(e) => setForm({ ...form, eligibility: e.target.value })}>
            {Object.entries(s.eligibilities).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-semibold">{s.purpose}</span>
          <input className={`${select} w-full`} maxLength={150} value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-semibold">{s.receiptNote}</span>
          <input className={`${select} w-full`} maxLength={300} value={form.receiptNote} onChange={(e) => setForm({ ...form, receiptNote: e.target.value })} />
        </label>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}
        <button type="submit" disabled={busy || !form.amounts.length} className="rounded-full bg-maroon px-5 py-2 text-sm font-semibold text-cream disabled:opacity-60">{s.save}</button>
      </form>
      <section className="premium-card space-y-3 p-5 text-sm">
        <h3 className="font-semibold">{s.gateway}</h3>
        <p data-testid="funding-gateway">{gateway.name === "RAZORPAY" ? s.gatewayRazorpay(gateway.keyId, gateway.testMode) : gateway.name === "SIMULATED" ? s.gatewaySimulated : s.gatewayNone}</p>
        <p className={gateway.webhookConfigured ? "text-emerald-700" : "text-amber-700"}>{s.webhook(gateway.webhookConfigured)}</p>
        <p className="text-xs text-muted-foreground">{s.webhookUrl}</p>
        <code className="block break-all rounded-lg bg-muted px-3 py-2 text-xs">{webhookUrl}</code>
      </section>
    </div>
  );
}

// ---- Audit log -----------------------------------------------------------------------------------------------------

function AuditView({ t, lang }) {
  const [page, setPage] = useState(1);
  const { data, error } = useLoad(() => fundingApi.admin.audit({ page }), [page]);
  const a = t.audit;
  const columns = [
    { key: "when", label: a.when },
    { key: "action", label: a.action },
    { key: "actorType", label: a.actor },
    { key: "change", label: a.change },
    { key: "remarks", label: a.remarks },
    { key: "paymentId", label: a.payment },
  ];
  const rows = (data?.rows || []).map((log) => ({ ...log, when: dateTime(log.createdAt, lang), change: log.fromStatus || log.toStatus ? `${log.fromStatus || "—"} → ${log.toStatus || "—"}` : "" }));
  return (
    <div className="space-y-3">
      <div className="flex justify-end"><ExportMenu filename="npsi-funding-audit" title={`${t.title} — ${t.views.audit}`} columns={columns} rows={rows} /></div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="overflow-x-auto rounded-2xl border border-gold/30 bg-card">
        <table className="w-full min-w-[900px] text-left text-sm" aria-label={t.views.audit}>
          <thead className="border-b border-border bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>{columns.map((col) => <th key={col.key} className="px-3 py-2">{col.label}</th>)}</tr>
          </thead>
          <tbody>
            {!data && !error && <tr><td colSpan={6} className="px-3 py-8 text-center"><Loader2 className="mx-auto h-6 w-6 animate-spin text-maroon" /></td></tr>}
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-border last:border-0">
                {columns.map((col) => <td key={col.key} className={`px-3 py-2 ${col.key === "paymentId" ? "font-mono text-[11px]" : ""}`}>{row[col.key] ?? ""}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data && <TablePagination page={page} totalPages={Math.max(1, Math.ceil(data.total / data.pageSize))} totalItems={data.total} pageSize={data.pageSize} onPageChange={setPage} />}
    </div>
  );
}

