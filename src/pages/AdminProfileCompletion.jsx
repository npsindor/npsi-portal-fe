import React, { useEffect, useMemo, useState } from "react";
import { Gauge } from "lucide-react";
import { Navigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useLang } from "@/lib/i18n";
import { isSuperAdmin } from "@/lib/admin-access";
import { useTableControls } from "@/lib/useTableControls";
import SearchBox from "@/components/admin/SearchBox";
import TablePagination from "@/components/admin/TablePagination";
import ExportMenu from "@/components/ExportMenu";
import { VillageFilter, matchesVillage } from "@/components/admin/TableFilters";

// Admin → Profile Completion (super admin only): every member account (family head, student or not approved yet)
// with the same percentage the member sees on their own dashboard, lowest first, and the steps still missing.
// A family head without an email (or without a verified mobile) never reaches 100%.
const COPY = {
  en: {
    title: "Profile Completion",
    sub: "How complete each member's profile is — the same percentage the member sees on their dashboard. A profile without an email or a verified mobile number is never 100%.",
    searchPh: "Search name, family ID, village, mobile, email…",
    show: "Show",
    filters: { all: "All", incomplete: "Incomplete", complete: "Complete (100%)", noEmail: "No email", noMobile: "Mobile not verified" },
    typeLabel: "Type",
    types: { all: "All", FAMILY: "Family head", STUDENT: "Student", NONE: "Not approved yet" },
    total: (n) => `${n} ${n === 1 ? "member" : "members"}`,
    summary: (complete, all, noEmail) => `${complete} of ${all} complete · ${noEmail} without email`,
    empty: "No members in this view.",
    thMember: "Member",
    thFamily: "Family / student",
    thContact: "Email / mobile",
    thPercent: "Complete",
    thMissing: "Missing",
    thVillage: "Village",
    noEmail: "No email",
    noMobile: "No mobile",
    unverified: "not verified",
    done: "All done",
    steps: {
      mobileVerified: "Verified mobile",
      registrationSubmitted: "Registration",
      paymentVerified: "Payment verification",
      approved: "Approval",
      email: "Email",
      photo: "Photo",
      details: "Education / occupation",
      familyMembers: "Family members",
    },
  },
  hi: {
    title: "प्रोफ़ाइल पूर्णता",
    sub: "हर सदस्य की प्रोफ़ाइल कितनी पूरी है — वही प्रतिशत जो सदस्य अपने डैशबोर्ड पर देखता है। ईमेल या सत्यापित मोबाइल नंबर के बिना प्रोफ़ाइल कभी 100% नहीं होती।",
    searchPh: "नाम, परिवार आईडी, गाँव, मोबाइल, ईमेल खोजें…",
    show: "दिखाएँ",
    filters: { all: "सभी", incomplete: "अधूरी", complete: "पूरी (100%)", noEmail: "ईमेल नहीं", noMobile: "मोबाइल सत्यापित नहीं" },
    typeLabel: "प्रकार",
    types: { all: "सभी", FAMILY: "परिवार मुखिया", STUDENT: "विद्यार्थी", NONE: "अभी स्वीकृत नहीं" },
    total: (n) => `${n} सदस्य`,
    summary: (complete, all, noEmail) => `${all} में से ${complete} पूरी · ${noEmail} बिना ईमेल`,
    empty: "इस दृश्य में कोई सदस्य नहीं।",
    thMember: "सदस्य",
    thFamily: "परिवार / विद्यार्थी",
    thContact: "ईमेल / मोबाइल",
    thPercent: "पूर्णता",
    thMissing: "बाकी",
    thVillage: "गाँव",
    noEmail: "ईमेल नहीं",
    noMobile: "मोबाइल नहीं",
    unverified: "सत्यापित नहीं",
    done: "सब पूरा",
    steps: {
      mobileVerified: "सत्यापित मोबाइल",
      registrationSubmitted: "पंजीकरण",
      paymentVerified: "भुगतान सत्यापन",
      approved: "स्वीकृति",
      email: "ईमेल",
      photo: "फोटो",
      details: "शिक्षा / व्यवसाय",
      familyMembers: "परिवार के सदस्य",
    },
  },
};

const FILTERS = {
  all: () => true,
  incomplete: (row) => row.percent < 100,
  complete: (row) => row.percent >= 100,
  noEmail: (row) => !row.email,
  noMobile: (row) => !row.phone || !row.phoneVerified,
};

const barColor = (percent) => (percent >= 100 ? "bg-emerald-600" : percent >= 60 ? "bg-gold-dark" : "bg-maroon");

export default function AdminProfileCompletion() {
  const { user } = useAuth();
  const { lang } = useLang();
  const t = COPY[lang] || COPY.en;
  const superAdmin = isSuperAdmin(user);
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [type, setType] = useState("all");
  const [village, setVillage] = useState("");

  useEffect(() => {
    if (!superAdmin) return;
    base44.registrations
      .allCompletions()
      .then((list) => setRows(Array.isArray(list) ? list : []))
      .catch((cause) => {
        setError(cause.message || String(cause));
        setRows([]);
      });
  }, [superAdmin]);

  const stepNames = (keys) => (keys || []).map((key) => t.steps[key] || key);
  const prepared = useMemo(
    () => (rows || []).map((row) => ({ ...row, name: row.name || "", email: row.email || "", phone: row.phone || "", familyId: row.familyId || row.studentId || "", familyName: row.familyName || "", village: row.village || "" })),
    [rows],
  );
  const narrowed = useMemo(
    () => prepared.filter((row) => FILTERS[filter](row) && (type === "all" || row.type === type) && matchesVillage(village, row.village)),
    [prepared, filter, type, village],
  );
  const { search, setSearch, suggestions, page, setPage, totalPages, totalItems, startIndex, pageSize, pageItems, filtered } = useTableControls(narrowed, {
    searchFields: ["name", "familyId", "familyName", "village", "phone", "email"],
    pageSize: 25,
  });

  if (!superAdmin) return <Navigate to="/admin" replace />;

  const complete = prepared.filter((row) => row.percent >= 100).length;
  const withoutEmail = prepared.filter((row) => !row.email).length;
  const exportColumns = [
    { key: "name", label: t.thMember },
    { key: "typeLabel", label: t.typeLabel },
    { key: "familyId", label: "ID" },
    { key: "familyName", label: t.thFamily },
    { key: "village", label: t.thVillage },
    { key: "email", label: "Email" },
    { key: "phone", label: "Mobile" },
    { key: "percent", label: `${t.thPercent} %` },
    { key: "missingLabel", label: t.thMissing },
  ];
  const exportRows = filtered.map((row) => ({ ...row, typeLabel: t.types[row.type] || row.type, missingLabel: stepNames(row.missing).join(", "), missing: undefined }));
  const select = "h-10 rounded-xl border border-border bg-card px-3 text-sm outline-none focus:border-maroon";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 font-display text-3xl font-semibold text-maroon">
            <Gauge className="h-7 w-7 text-gold-dark" aria-hidden="true" /> {t.title}
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{t.sub}</p>
        </div>
        <ExportMenu filename="profile-completion" title={t.title} columns={exportColumns} rows={exportRows} />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-[240px] flex-1">
          <SearchBox value={search} onChange={setSearch} suggestions={suggestions} placeholder={t.searchPh} />
        </div>
        <select aria-label={t.show} data-testid="completion-filter" className={select} value={filter} onChange={(e) => { setFilter(e.target.value); setPage(1); }}>
          {Object.entries(t.filters).map(([key, label]) => (
            <option key={key} value={key}>{t.show}: {label}</option>
          ))}
        </select>
        <select aria-label={t.typeLabel} data-testid="completion-type" className={select} value={type} onChange={(e) => { setType(e.target.value); setPage(1); }}>
          {Object.entries(t.types).map(([key, label]) => (
            <option key={key} value={key}>{t.typeLabel}: {label}</option>
          ))}
        </select>
        <VillageFilter rows={prepared} getVillage={(row) => row.village} value={village} onChange={(v) => { setVillage(v); setPage(1); }} />
      </div>

      {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
      {rows !== null && (
        <p role="status" className="text-sm text-muted-foreground">
          {t.total(totalItems)} · {t.summary(complete, prepared.length, withoutEmail)}
        </p>
      )}

      <div className="overflow-x-auto rounded-2xl border border-gold/30 bg-card">
        <table aria-label={t.title} className="w-full min-w-[900px] text-left text-sm">
          <thead className="border-b border-border bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3">#</th>
              <th className="px-4 py-3">{t.thMember}</th>
              <th className="px-4 py-3">{t.thFamily}</th>
              <th className="px-4 py-3">{t.thContact}</th>
              <th className="px-4 py-3">{t.thPercent}</th>
              <th className="px-4 py-3">{t.thMissing}</th>
            </tr>
          </thead>
          <tbody>
            {rows === null && (
              <tr><td colSpan={6} className="px-4 py-10 text-center"><div className="mx-auto h-6 w-6 animate-spin rounded-full border-4 border-gold/30 border-t-maroon" /></td></tr>
            )}
            {rows !== null && filtered.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">{t.empty}</td></tr>
            )}
            {pageItems.map((row, i) => (
              <tr key={row.userId} data-testid="completion-row" className="border-b border-border last:border-0 hover:bg-muted/30">
                <td className="px-4 py-3 text-muted-foreground">{startIndex + i + 1}</td>
                <td className="px-4 py-3">
                  <div className="font-semibold text-foreground">{row.name || "—"}</div>
                  <div className="text-[11px] text-muted-foreground">{t.types[row.type] || row.type}</div>
                </td>
                <td className="px-4 py-3">
                  <div>{row.familyName}</div>
                  <div className="font-mono text-[11px] text-muted-foreground">{row.familyId}{row.village ? ` · ${row.village}` : ""}</div>
                </td>
                <td className="px-4 py-3">
                  <div className={row.email ? "" : "font-semibold text-destructive"}>{row.email || t.noEmail}</div>
                  <div className={`text-[12px] ${row.phone && row.phoneVerified ? "text-muted-foreground" : "font-semibold text-destructive"}`}>
                    {row.phone ? `${row.phone}${row.phoneVerified ? "" : ` (${t.unverified})`}` : t.noMobile}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <div className="h-2 w-24 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={row.percent} aria-valuemin={0} aria-valuemax={100} aria-label={`${row.name} ${row.percent}%`}>
                      <div className={`h-full ${barColor(row.percent)}`} style={{ width: `${Math.max(0, Math.min(100, row.percent))}%` }} />
                    </div>
                    <span data-testid="completion-percent" className="font-semibold tabular-nums">{row.percent}%</span>
                  </div>
                </td>
                <td className="px-4 py-3">
                  {row.missing?.length ? (
                    <div className="flex flex-wrap gap-1">
                      {row.missing.map((key) => (
                        <span key={key} className={`rounded-full px-2 py-0.5 text-[11px] ${key === row.next ? "bg-maroon text-cream" : "bg-muted text-foreground"}`}>
                          {t.steps[key] || key}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-[12px] font-semibold text-emerald-700">{t.done}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <TablePagination page={page} totalPages={totalPages} totalItems={totalItems} pageSize={pageSize} onPageChange={setPage} />
    </div>
  );
}
