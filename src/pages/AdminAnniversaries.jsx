import React, { useEffect, useMemo, useState } from "react";
import { Heart } from "lucide-react";
import { Navigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useLang } from "@/lib/i18n";
import { isSuperAdmin } from "@/lib/admin-access";
import { indiaToday } from "@/lib/dates";
import { useTableControls } from "@/lib/useTableControls";
import MemberAvatar from "@/components/MemberAvatar";
import SearchBox from "@/components/admin/SearchBox";
import TablePagination from "@/components/admin/TablePagination";
import ExportMenu from "@/components/ExportMenu";
import { VillageFilter, matchesVillage } from "@/components/admin/TableFilters";

// Admin → Anniversaries (super admin only): every married member who gave a marriage anniversary (Registration or
// My Family), a husband and wife of one family with the same date as one row, soonest first. Today / upcoming /
// all, search, village filter and export.
const COPY = {
  en: {
    title: "Anniversaries",
    sub: "Marriage anniversaries entered in Registration or My Family. Today's couples are wished on the home page (Today Anniversary).",
    searchPh: "Search name, family ID, village, mobile…",
    when: "Show",
    ranges: { today: "Today", week: "Next 7 days", month: "Next 30 days", all: "All" },
    total: (n) => `${n} ${n === 1 ? "anniversary" : "anniversaries"}`,
    empty: "No anniversaries in this view.",
    thCouple: "Couple / member",
    thFamily: "Family",
    thVillage: "Village",
    thDate: "Anniversary",
    thYears: "Years",
    thNext: "Next",
    thMobile: "Mobile",
    today: "Today 🎉",
    inDays: (n) => (n === 1 ? "Tomorrow" : `In ${n} days`),
    years: (n) => `${n}`,
  },
  hi: {
    title: "विवाह वर्षगांठ",
    sub: "पंजीकरण या मेरा परिवार में दर्ज विवाह वर्षगांठ। आज के दंपति को होम पेज पर (आज वैवाहिक वर्षगांठ) शुभकामनाएँ दिखती हैं।",
    searchPh: "नाम, परिवार आईडी, गाँव, मोबाइल खोजें…",
    when: "दिखाएँ",
    ranges: { today: "आज", week: "अगले 7 दिन", month: "अगले 30 दिन", all: "सभी" },
    total: (n) => `${n} वर्षगांठ`,
    empty: "इस दृश्य में कोई वर्षगांठ नहीं।",
    thCouple: "दंपति / सदस्य",
    thFamily: "परिवार",
    thVillage: "गाँव",
    thDate: "वर्षगांठ",
    thYears: "वर्ष",
    thNext: "अगली",
    thMobile: "मोबाइल",
    today: "आज 🎉",
    inDays: (n) => (n === 1 ? "कल" : `${n} दिन में`),
    years: (n) => `${n}`,
  },
};

const RANGE_DAYS = { today: 0, week: 7, month: 30, all: Infinity };
const HIDDEN = new Set(["INACTIVE", "Inactive", "REJECTED"]);
const isHead = (relationship) => /^(head|self)$/i.test(String(relationship || "").trim());

const dayNumber = (iso) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / 86400000;
const isLeap = (year) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
// The anniversary's date in a given year (29 February is kept on 28 February in other years, as on the home page).
const inYear = (iso, year) => {
  const monthDay = iso.slice(5, 10);
  return `${year}-${monthDay === "02-29" && !isLeap(year) ? "02-28" : monthDay}`;
};
// Days until the next anniversary (0 = today) and the number of years it completes then.
export const nextAnniversary = (iso, today = indiaToday()) => {
  const year = Number(today.slice(0, 4));
  let next = inYear(iso, year);
  if (next < today) next = inYear(iso, year + 1);
  return { days: dayNumber(next) - dayNumber(today), years: Number(next.slice(0, 4)) - Number(iso.slice(0, 4)), date: next };
};

export default function AdminAnniversaries() {
  const { user } = useAuth();
  const { lang } = useLang();
  const t = COPY[lang] || COPY.en;
  const locale = lang === "hi" ? "hi-IN" : "en-IN";
  const superAdmin = isSuperAdmin(user);
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [range, setRange] = useState("month");
  const [village, setVillage] = useState("");

  useEffect(() => {
    if (!superAdmin) return;
    Promise.all([base44.entities.FamilyMember.listAll("-createdAt"), base44.entities.Family.listAll("familyId")])
      .then(([members, families]) => {
        const byId = new Map(families.map((family) => [family.familyId, family]));
        const today = indiaToday();
        const couples = new Map();
        for (const member of members) {
          if (!/^\d{4}-\d{2}-\d{2}/.test(member.anniversaryDate || "") || HIDDEN.has(member.status)) continue;
          const date = member.anniversaryDate.slice(0, 10);
          const key = `${member.familyId}|${date}`;
          couples.set(key, [...(couples.get(key) || []), member]);
        }
        setRows(
          [...couples.entries()].map(([key, group]) => {
            const people = [...group].sort((a, b) => Number(isHead(b.relationship)) - Number(isHead(a.relationship))).slice(0, 2);
            const family = byId.get(people[0].familyId);
            const date = people[0].anniversaryDate.slice(0, 10);
            const next = nextAnniversary(date, today);
            return {
              id: key,
              name: people.map((p) => p.name).join(" & "),
              people,
              familyId: people[0].familyId,
              familyName: family?.familyName || "",
              village: family?.village || family?.nativePlace || "",
              anniversaryDate: date,
              years: next.years,
              daysToNext: next.days,
              nextDate: next.date,
              mobile: people.map((p) => p.mobile).find(Boolean) || family?.contactNumber || "",
            };
          }),
        );
      })
      .catch((cause) => {
        setError(cause.message || String(cause));
        setRows([]);
      });
  }, [superAdmin]);

  const narrowed = useMemo(
    () =>
      (rows || [])
        .filter((row) => row.daysToNext <= RANGE_DAYS[range] && matchesVillage(village, row.village))
        .sort((a, b) => a.daysToNext - b.daysToNext || a.name.localeCompare(b.name)),
    [rows, range, village],
  );
  const { search, setSearch, suggestions, page, setPage, totalPages, totalItems, startIndex, pageSize, pageItems, filtered } = useTableControls(narrowed, {
    searchFields: ["name", "familyId", "familyName", "village", "mobile"],
    pageSize: 20,
  });

  if (!superAdmin) return <Navigate to="/admin" replace />;

  const formatDate = (iso) => (iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale, { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) : "");
  const exportColumns = [
    { key: "name", label: t.thCouple },
    { key: "familyId", label: "Family ID" },
    { key: "familyName", label: t.thFamily },
    { key: "village", label: t.thVillage },
    { key: "anniversaryDate", label: t.thDate },
    { key: "years", label: t.thYears },
    { key: "nextDate", label: t.thNext },
    { key: "mobile", label: t.thMobile },
  ];
  const exportRows = filtered.map(({ people: _people, ...row }) => row);
  const select = "h-10 rounded-xl border border-border bg-card px-3 text-sm outline-none focus:border-maroon";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 font-display text-3xl font-semibold text-maroon">
            <Heart className="h-7 w-7 text-gold-dark" aria-hidden="true" /> {t.title}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{t.sub}</p>
        </div>
        <ExportMenu filename="anniversaries" title={t.title} columns={exportColumns} rows={exportRows} />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-[240px] flex-1">
          <SearchBox value={search} onChange={setSearch} suggestions={suggestions} placeholder={t.searchPh} />
        </div>
        <select aria-label={t.when} className={select} value={range} onChange={(e) => { setRange(e.target.value); setPage(1); }}>
          {Object.entries(t.ranges).map(([key, label]) => (
            <option key={key} value={key}>{t.when}: {label}</option>
          ))}
        </select>
        <VillageFilter rows={rows || []} getVillage={(row) => row.village} value={village} onChange={(v) => { setVillage(v); setPage(1); }} />
      </div>

      {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
      {rows !== null && <p role="status" className="text-sm text-muted-foreground">{t.total(totalItems)}</p>}

      <div className="overflow-x-auto rounded-2xl border border-gold/30 bg-card">
        <table aria-label={t.title} className="w-full min-w-[820px] text-left text-sm">
          <thead className="border-b border-border bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3">#</th>
              <th className="px-4 py-3">{t.thCouple}</th>
              <th className="px-4 py-3">{t.thFamily}</th>
              <th className="px-4 py-3">{t.thDate}</th>
              <th className="px-4 py-3">{t.thYears}</th>
              <th className="px-4 py-3">{t.thNext}</th>
              <th className="px-4 py-3">{t.thMobile}</th>
            </tr>
          </thead>
          <tbody>
            {rows === null && (
              <tr><td colSpan={7} className="px-4 py-10 text-center"><div className="mx-auto h-6 w-6 animate-spin rounded-full border-4 border-gold/30 border-t-maroon" /></td></tr>
            )}
            {rows !== null && filtered.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">{t.empty}</td></tr>
            )}
            {pageItems.map((row, i) => (
              <tr key={row.id} className={`border-b border-border last:border-0 hover:bg-muted/30 ${row.daysToNext === 0 ? "bg-gold/10" : ""}`}>
                <td className="px-4 py-3 text-muted-foreground">{startIndex + i + 1}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex -space-x-2">
                      {row.people.map((p) => <MemberAvatar key={p.id} name={p.name} photoUrl={p.photoUrl} size={32} />)}
                    </div>
                    <span className="font-semibold text-foreground">{row.name}</span>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div>{row.familyName}</div>
                  <div className="font-mono text-[11px] text-muted-foreground">{row.familyId}{row.village ? ` · ${row.village}` : ""}</div>
                </td>
                <td className="px-4 py-3 whitespace-nowrap">{formatDate(row.anniversaryDate)}</td>
                <td className="px-4 py-3">{t.years(row.years)}</td>
                <td className="px-4 py-3 whitespace-nowrap">
                  {row.daysToNext === 0 ? <span className="font-semibold text-maroon">{t.today}</span> : t.inDays(row.daysToNext)}
                </td>
                <td className="px-4 py-3 whitespace-nowrap">{row.mobile}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <TablePagination page={page} totalPages={totalPages} totalItems={totalItems} pageSize={pageSize} onPageChange={setPage} />
    </div>
  );
}
