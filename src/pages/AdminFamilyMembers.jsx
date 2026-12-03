import React, { useEffect, useMemo, useState } from "react";
import { Eye, X } from "lucide-react";
import { Link, Navigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useLang } from "@/lib/i18n";
import { isSuperAdmin } from "@/lib/admin-access";
import { useTableControls } from "@/lib/useTableControls";
import { MARITAL_STATUSES, optionLabel, EDUCATION_LEVELS, OCCUPATIONS } from "@/lib/member-options";
import StatusBadge from "@/components/StatusBadge";
import MemberAvatar from "@/components/MemberAvatar";
import SearchBox from "@/components/admin/SearchBox";
import TablePagination from "@/components/admin/TablePagination";
import DateRangeFilter from "@/components/admin/DateRangeFilter";
import ExportMenu from "@/components/ExportMenu";
import MemberDetails, { formatDob, memberAge } from "@/components/admin/MemberDetails";
import { VillageFilter, matchesVillage } from "@/components/admin/TableFilters";

// Admin → Family Members (super admin only): every member of every family in one table, including the members a
// family head added from My Family, with everything they entered. Search, filters, a details panel and export.
const COPY = {
  en: {
    title: "Family Members",
    sub: "Every member of every family, including members added by the family head, with all their details.",
    searchPh: "Search name, member / family ID, mobile, email, family, village...",
    all: "All", status: "Status", gender: "Gender", marital: "Marital status", notGiven: "Not given",
    thMember: "Member", thFamily: "Family", thRelation: "Relationship", thGender: "Gender", thDob: "Date of birth", thAge: "Age",
    thContact: "Contact", thMarital: "Marital status", thStatus: "Status", thAdded: "Added on", thActions: "Actions",
    thMembershipId: "Member ID", thFamilyId: "Family ID", thFamilyName: "Family name", thHead: "Family head", thVillage: "Village",
    thMobile: "Mobile", thEmail: "Email", thEducation: "Education", thOccupation: "Occupation", thSchool: "School / College", thCompany: "Company", thAddress: "Address", thPhoto: "Photo",
    view: "View", details: "Member details", family: "Family", openFamily: "Open in Families", empty: "No members found.", total: (n) => `${n} members`,
    refused: "Only the super admin can see every family's members.",
    genders: { Male: "Male", Female: "Female", Other: "Other" },
  },
  hi: {
    title: "परिवार सदस्य",
    sub: "हर परिवार के सभी सदस्य, परिवार मुखिया द्वारा जोड़े गए सदस्यों सहित, उनकी पूरी जानकारी के साथ।",
    searchPh: "नाम, सदस्य / परिवार आईडी, मोबाइल, ईमेल, परिवार, गाँव से खोजें...",
    all: "सभी", status: "स्थिति", gender: "लिंग", marital: "वैवाहिक स्थिति", notGiven: "नहीं दिया",
    thMember: "सदस्य", thFamily: "परिवार", thRelation: "रिश्ता", thGender: "लिंग", thDob: "जन्म तिथि", thAge: "आयु",
    thContact: "संपर्क", thMarital: "वैवाहिक स्थिति", thStatus: "स्थिति", thAdded: "जोड़ा गया", thActions: "कार्य",
    thMembershipId: "सदस्य आईडी", thFamilyId: "परिवार आईडी", thFamilyName: "परिवार का नाम", thHead: "परिवार मुखिया", thVillage: "गाँव",
    thMobile: "मोबाइल", thEmail: "ईमेल", thEducation: "शिक्षा", thOccupation: "व्यवसाय", thSchool: "स्कूल / कॉलेज", thCompany: "कंपनी", thAddress: "पता", thPhoto: "फ़ोटो",
    view: "देखें", details: "सदस्य विवरण", family: "परिवार", openFamily: "परिवार में खोलें", empty: "कोई सदस्य नहीं मिला।", total: (n) => `${n} सदस्य`,
    refused: "सभी परिवारों के सदस्य केवल सुपर एडमिन देख सकते हैं।",
    genders: { Male: "पुरुष", Female: "महिला", Other: "अन्य" },
  },
};
const STATUSES = ["ACTIVE", "PENDING", "INACTIVE"];
const memberVillage = (m) => m.village;
const GENDERS = ["Male", "Female", "Other"];

export default function AdminFamilyMembers() {
  const { user } = useAuth();
  const { lang } = useLang();
  const t = COPY[lang] || COPY.en;
  const locale = lang === "hi" ? "hi-IN" : "en-IN";
  const superAdmin = isSuperAdmin(user);
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [gender, setGender] = useState("");
  const [marital, setMarital] = useState("");
  const [village, setVillage] = useState("");
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    if (!superAdmin) return;
    Promise.all([base44.entities.FamilyMember.listAll("-createdAt"), base44.entities.Family.listAll("familyId")])
      .then(([members, families]) => {
        const byId = new Map(families.map((family) => [family.familyId, family]));
        setRows(
          members.map((member) => {
            const family = byId.get(member.familyId);
            const age = memberAge(member.dob);
            return {
              ...member,
              familyName: family?.familyName || "",
              headName: family?.headName || "",
              village: family?.village || family?.nativePlace || "",
              familyRowId: family?.id || "",
              age: age ?? "",
            };
          }),
        );
      })
      .catch((cause) => { setError(cause.message || String(cause)); setRows([]); });
  }, [superAdmin]);

  const narrowed = useMemo(
    () =>
      (rows || []).filter(
        (m) =>
          (!status || m.status === status) &&
          (!gender || (gender === "-" ? !m.gender : m.gender === gender)) &&
          (!marital || (marital === "-" ? !m.maritalStatus : m.maritalStatus === marital)) &&
          matchesVillage(village, m.village),
      ),
    [rows, status, gender, marital, village],
  );
  const { search, setSearch, suggestions, page, setPage, totalPages, totalItems, startIndex, pageSize, pageItems, filtered, dateFrom, setDateFrom, dateTo, setDateTo } = useTableControls(narrowed, {
    searchFields: ["name", "membershipId", "familyId", "familyName", "headName", "village", "mobile", "email", "relationship", "schoolCollege", "companyName", "address"],
    dateField: "createdAt",
    pageSize: 20,
  });

  if (!superAdmin) return <Navigate to="/admin" replace />;

  const exportColumns = [
    { key: "membershipId", label: t.thMembershipId },
    { key: "name", label: t.thMember },
    { key: "relationship", label: t.thRelation },
    { key: "familyId", label: t.thFamilyId },
    { key: "familyName", label: t.thFamilyName },
    { key: "headName", label: t.thHead },
    { key: "village", label: t.thVillage },
    { key: "gender", label: t.thGender },
    { key: "dob", label: t.thDob },
    { key: "age", label: t.thAge },
    { key: "maritalLabel", label: t.thMarital },
    { key: "anniversaryDate", label: lang === "hi" ? "विवाह वर्षगांठ" : "Anniversary" },
    { key: "mobile", label: t.thMobile },
    { key: "email", label: t.thEmail },
    { key: "educationLabel", label: t.thEducation },
    { key: "occupationLabel", label: t.thOccupation },
    { key: "schoolCollege", label: t.thSchool },
    { key: "companyName", label: t.thCompany },
    { key: "address", label: t.thAddress },
    { key: "photoUrl", label: t.thPhoto },
    { key: "status", label: t.thStatus },
    { key: "createdAt", label: t.thAdded },
  ];
  const exportRows = filtered.map((m) => ({
    ...m,
    maritalLabel: optionLabel(MARITAL_STATUSES, m.maritalStatus, lang),
    educationLabel: optionLabel(EDUCATION_LEVELS, m.education, lang),
    occupationLabel: optionLabel(OCCUPATIONS, m.occupation, lang),
  }));
  const select = "h-10 rounded-xl border border-border bg-card px-3 text-sm outline-none focus:border-maroon";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold text-maroon">{t.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t.sub}</p>
        </div>
        <ExportMenu filename="family-members" title={t.title} columns={exportColumns} rows={exportRows} />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-[240px] flex-1"><SearchBox value={search} onChange={setSearch} suggestions={suggestions} placeholder={t.searchPh} /></div>
        <select aria-label={t.status} className={select} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">{t.status}: {t.all}</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select aria-label={t.gender} className={select} value={gender} onChange={(e) => { setGender(e.target.value); setPage(1); }}>
          <option value="">{t.gender}: {t.all}</option>
          {GENDERS.map((g) => <option key={g} value={g}>{t.genders[g]}</option>)}
          <option value="-">{t.notGiven}</option>
        </select>
        <select aria-label={t.marital} className={select} value={marital} onChange={(e) => { setMarital(e.target.value); setPage(1); }}>
          <option value="">{t.marital}: {t.all}</option>
          {MARITAL_STATUSES.map((o) => <option key={o.value} value={o.value}>{lang === "hi" ? o.hi : o.en}</option>)}
          <option value="-">{t.notGiven}</option>
        </select>
        <VillageFilter rows={rows || []} getVillage={memberVillage} value={village} onChange={(v) => { setVillage(v); setPage(1); }} />
        <DateRangeFilter from={dateFrom} to={dateTo} onFromChange={setDateFrom} onToChange={setDateTo} />
      </div>

      {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
      {rows !== null && <p role="status" className="text-sm text-muted-foreground">{t.total(totalItems)}</p>}

      <div className="overflow-x-auto rounded-2xl border border-gold/30 bg-card">
        <table aria-label={t.title} className="w-full min-w-[980px] text-left text-sm">
          <thead className="border-b border-border bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3">#</th>
              <th className="px-4 py-3">{t.thMember}</th>
              <th className="px-4 py-3">{t.thFamily}</th>
              <th className="px-4 py-3">{t.thRelation}</th>
              <th className="px-4 py-3">{t.thDob}</th>
              <th className="px-4 py-3">{t.thContact}</th>
              <th className="px-4 py-3">{t.thMarital}</th>
              <th className="px-4 py-3">{t.thStatus}</th>
              <th className="px-4 py-3">{t.thAdded}</th>
              <th className="px-4 py-3 text-right">{t.thActions}</th>
            </tr>
          </thead>
          <tbody>
            {rows === null && (
              <tr><td colSpan={10} className="px-4 py-10 text-center"><div className="mx-auto h-6 w-6 animate-spin rounded-full border-4 border-gold/30 border-t-maroon" /></td></tr>
            )}
            {rows !== null && filtered.length === 0 && (
              <tr><td colSpan={10} className="px-4 py-10 text-center text-muted-foreground">{t.empty}</td></tr>
            )}
            {pageItems.map((m, i) => (
              <tr key={m.id} className="border-b border-border last:border-0 hover:bg-muted/30">
                <td className="px-4 py-3 text-muted-foreground">{startIndex + i + 1}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <MemberAvatar name={m.name || "?"} photoUrl={m.photoUrl} size={36} />
                    <div className="min-w-0">
                      <div className="font-medium text-foreground">{m.name}</div>
                      <div className="font-mono text-[11px] text-maroon">{m.membershipId || "—"}</div>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="text-foreground">{m.familyName || "—"}</div>
                  <div className="font-mono text-[11px] text-muted-foreground">{m.familyId}{m.village ? ` · ${m.village}` : ""}</div>
                </td>
                <td className="px-4 py-3 text-muted-foreground">{m.relationship || "—"}{m.gender ? ` · ${t.genders[m.gender] || m.gender}` : ""}</td>
                <td className="px-4 py-3 text-muted-foreground">{m.dob ? `${formatDob(m.dob, lang)}${m.age !== "" ? ` (${m.age})` : ""}` : "—"}</td>
                <td className="px-4 py-3 text-xs text-muted-foreground">
                  <div>{m.mobile || "—"}</div>
                  {m.email && <div className="max-w-[200px] truncate">{m.email}</div>}
                </td>
                <td className="px-4 py-3 text-muted-foreground">{optionLabel(MARITAL_STATUSES, m.maritalStatus, lang) || "—"}</td>
                <td className="px-4 py-3"><StatusBadge status={m.status} /></td>
                <td className="px-4 py-3 text-muted-foreground">{m.createdAt ? new Date(m.createdAt).toLocaleDateString(locale) : "—"}</td>
                <td className="px-4 py-3 text-right">
                  <button type="button" onClick={() => setSelected(m)} className="inline-flex items-center gap-1 rounded-full border border-gold/40 px-3 py-1.5 text-xs font-semibold text-maroon hover:bg-gold/10">
                    <Eye className="h-3.5 w-3.5" /> {t.view}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <TablePagination page={page} totalPages={totalPages} totalItems={totalItems} pageSize={pageSize} onPageChange={setPage} />
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50" onClick={() => setSelected(null)}>
          <div role="dialog" aria-label={t.details} className="h-full w-full max-w-xl overflow-y-auto bg-card p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-maroon">{t.details}</h2>
              <button type="button" aria-label="Close" onClick={() => setSelected(null)} className="rounded-full p-1.5 text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>
            </div>
            <div className="mt-4"><MemberDetails member={selected} lang={lang} showFamily /></div>
            <div className="mt-4 rounded-xl border border-border p-3 text-sm">
              <div className="text-xs font-semibold uppercase tracking-wide text-maroon">{t.family}</div>
              <div className="mt-1 font-medium text-foreground">{selected.familyName || "—"} <span className="font-mono text-xs text-muted-foreground">({selected.familyId})</span></div>
              <div className="text-xs text-muted-foreground">{[selected.headName && `${t.thHead}: ${selected.headName}`, selected.village].filter(Boolean).join(" · ")}</div>
              <Link to={`/admin/families?q=${encodeURIComponent(selected.familyId)}`} className="mt-2 inline-block text-xs font-semibold text-maroon hover:underline">{t.openFamily} →</Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
