import React, { useEffect, useMemo, useState } from "react";
import { Eye, EyeOff, Loader2, Trash2 } from "lucide-react";
import { Navigate } from "react-router-dom";
import { birthdayWishesApi } from "@/api/birthdayWishesApi";
import { useAuth } from "@/lib/AuthContext";
import { useLang } from "@/lib/i18n";
import { isSuperAdmin } from "@/lib/admin-access";
import { useTableControls } from "@/lib/useTableControls";
import { useToast } from "@/components/ui/use-toast";
import SearchBox from "@/components/admin/SearchBox";
import TablePagination from "@/components/admin/TablePagination";
import DateRangeFilter from "@/components/admin/DateRangeFilter";
import ExportMenu from "@/components/ExportMenu";

// Admin → Birthday Wishes (super admin only): every wish sent from the home page birthday cards, with the sender's
// details and, for public visitors, their IP address. Hide spam or abuse (the family no longer sees it), show it again,
// or delete it; each of these is recorded in the audit log.
const COPY = {
  en: {
    title: "Birthday Wishes",
    sub: "Wishes sent from the home page birthday cards. Hide or delete spam and abusive messages; every action is in the audit log.",
    searchPh: "Search recipient, sender, message, member ID, IP...",
    type: "Sender type", status: "Status", all: "All", member: "Member", visitor: "Public Visitor",
    visible: "Visible", hidden: "Hidden",
    thRecipient: "Recipient", thSender: "Sender", thMessage: "Message", thIp: "IP address", thDate: "Sent on", thStatus: "Status", thActions: "Actions",
    hide: "Hide", show: "Show", del: "Delete",
    hideNote: "Why are you hiding this wish? (optional)",
    confirmDelete: "Delete this wish permanently? A copy is kept in the audit log.",
    hiddenToast: "Wish hidden", shownToast: "Wish visible again", deletedToast: "Wish deleted", failed: "Action failed",
    total: (n) => `${n} wishes`, empty: "No birthday wishes found.", byMember: "account",
  },
  hi: {
    title: "जन्मदिन शुभकामनाएँ",
    sub: "होम पेज के जन्मदिन कार्ड से भेजी गई शुभकामनाएँ। स्पैम या अपमानजनक संदेश छिपाएँ या हटाएँ; हर कार्रवाई ऑडिट लॉग में दर्ज होती है।",
    searchPh: "प्राप्तकर्ता, भेजने वाले, संदेश, सदस्य आईडी, आईपी से खोजें...",
    type: "भेजने वाले का प्रकार", status: "स्थिति", all: "सभी", member: "सदस्य", visitor: "सार्वजनिक आगंतुक",
    visible: "दिख रही", hidden: "छिपी हुई",
    thRecipient: "प्राप्तकर्ता", thSender: "भेजने वाले", thMessage: "संदेश", thIp: "आईपी पता", thDate: "भेजी गई", thStatus: "स्थिति", thActions: "कार्य",
    hide: "छिपाएँ", show: "दिखाएँ", del: "हटाएँ",
    hideNote: "यह शुभकामना क्यों छिपा रहे हैं? (वैकल्पिक)",
    confirmDelete: "यह शुभकामना स्थायी रूप से हटाएँ? इसकी प्रति ऑडिट लॉग में रहेगी।",
    hiddenToast: "शुभकामना छिपाई गई", shownToast: "शुभकामना फिर से दिख रही है", deletedToast: "शुभकामना हटाई गई", failed: "कार्रवाई विफल",
    total: (n) => `${n} शुभकामनाएँ`, empty: "कोई जन्मदिन शुभकामना नहीं मिली।", byMember: "खाता",
  },
};

export default function AdminBirthdayWishes() {
  const { user } = useAuth();
  const { lang } = useLang();
  const { toast } = useToast();
  const t = COPY[lang] || COPY.en;
  const locale = lang === "hi" ? "hi-IN" : "en-IN";
  const superAdmin = isSuperAdmin(user);
  const [rows, setRows] = useState(null);
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState("");

  const load = () => birthdayWishesApi.list().then(setRows, (error) => { setRows([]); toast({ title: t.failed, description: error.message, variant: "destructive" }); });
  useEffect(() => { if (superAdmin) load(); }, [superAdmin]);

  const narrowed = useMemo(() => (rows || []).filter((w) => (!type || w.senderType === type) && (!status || w.moderationStatus === status)), [rows, type, status]);
  const { search, setSearch, suggestions, page, setPage, totalPages, totalItems, pageSize, pageItems, filtered, dateFrom, setDateFrom, dateTo, setDateTo } = useTableControls(narrowed, {
    searchFields: ["recipientName", "recipientMembershipId", "recipientFamilyId", "senderName", "message", "ipAddress", "senderFamilyId"],
    dateField: "createdAt",
    pageSize: 20,
  });
  if (!superAdmin) return <Navigate to="/admin" replace />;

  const act = async (wish, action) => {
    let note;
    if (action === "HIDDEN") {
      note = window.prompt(t.hideNote, "");
      if (note === null) return;
    }
    if (action === "DELETE" && !window.confirm(t.confirmDelete)) return;
    setBusy(wish.id);
    try {
      if (action === "DELETE") {
        await birthdayWishesApi.remove(wish.id);
        setRows((all) => all.filter((row) => row.id !== wish.id));
        toast({ title: t.deletedToast });
      } else {
        const updated = await birthdayWishesApi.moderate(wish.id, action, note || null);
        setRows((all) => all.map((row) => (row.id === wish.id ? updated : row)));
        toast({ title: action === "HIDDEN" ? t.hiddenToast : t.shownToast });
      }
    } catch (error) {
      toast({ title: t.failed, description: error.message, variant: "destructive" });
    } finally {
      setBusy("");
    }
  };

  const exportColumns = [
    { key: "createdAt", label: t.thDate },
    { key: "recipientName", label: t.thRecipient },
    { key: "occasion", label: "Occasion" },
    { key: "recipientMembershipId", label: "Member ID" },
    { key: "recipientFamilyId", label: "Family ID" },
    { key: "senderName", label: t.thSender },
    { key: "senderType", label: t.type },
    { key: "message", label: t.thMessage },
    { key: "ipAddress", label: t.thIp },
    { key: "moderationStatus", label: t.thStatus },
    { key: "moderationNote", label: "Note" },
  ];
  const select = "h-10 rounded-xl border border-border bg-card px-3 text-sm outline-none focus:border-maroon";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold text-maroon">{t.title}</h1>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{t.sub}</p>
        </div>
        <ExportMenu filename="birthday-wishes" title={t.title} columns={exportColumns} rows={filtered} />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-[240px] flex-1"><SearchBox value={search} onChange={setSearch} suggestions={suggestions} placeholder={t.searchPh} /></div>
        <select aria-label={t.type} className={select} value={type} onChange={(e) => { setType(e.target.value); setPage(1); }}>
          <option value="">{t.type}: {t.all}</option>
          <option value="MEMBER">{t.member}</option>
          <option value="PUBLIC">{t.visitor}</option>
        </select>
        <select aria-label={t.status} className={select} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">{t.status}: {t.all}</option>
          <option value="VISIBLE">{t.visible}</option>
          <option value="HIDDEN">{t.hidden}</option>
        </select>
        <DateRangeFilter from={dateFrom} to={dateTo} onFromChange={setDateFrom} onToChange={setDateTo} />
      </div>
      {rows !== null && <p role="status" className="text-sm text-muted-foreground">{t.total(totalItems)}</p>}

      <div className="overflow-x-auto rounded-2xl border border-gold/30 bg-card">
        <table aria-label={t.title} className="w-full min-w-[960px] text-left text-sm">
          <thead className="border-b border-border bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3">{t.thRecipient}</th>
              <th className="px-4 py-3">{t.thSender}</th>
              <th className="px-4 py-3">{t.thMessage}</th>
              <th className="px-4 py-3">{t.thIp}</th>
              <th className="px-4 py-3">{t.thDate}</th>
              <th className="px-4 py-3">{t.thStatus}</th>
              <th className="px-4 py-3 text-right">{t.thActions}</th>
            </tr>
          </thead>
          <tbody>
            {rows === null && <tr><td colSpan={7} className="px-4 py-10 text-center"><div className="mx-auto h-6 w-6 animate-spin rounded-full border-4 border-gold/30 border-t-maroon" /></td></tr>}
            {rows !== null && filtered.length === 0 && <tr><td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">{t.empty}</td></tr>}
            {pageItems.map((w) => (
              <tr key={w.id} className={`border-b border-border align-top last:border-0 ${w.moderationStatus === "HIDDEN" ? "bg-muted/40 opacity-75" : "hover:bg-muted/30"}`}>
                <td className="px-4 py-3">
                  <div className="font-medium text-foreground">{w.recipientName || "—"}</div>
                  {w.occasion === "ANNIVERSARY" && <div className="text-[11px] font-semibold text-maroon">💐 {lang === "hi" ? "विवाह वर्षगांठ" : "Anniversary"}</div>}
                  <div className="font-mono text-[11px] text-muted-foreground">{w.recipientMembershipId || w.recipientMemberId} · {w.recipientFamilyId}</div>
                </td>
                <td className="px-4 py-3">
                  <div className="font-medium text-foreground">{w.senderName}</div>
                  <div className="text-[11px] text-muted-foreground">{w.senderType === "MEMBER" ? `${t.member}${w.senderFamilyId ? ` · ${w.senderFamilyId}` : ` · ${t.byMember}`}` : t.visitor}</div>
                </td>
                <td className="max-w-[320px] px-4 py-3"><p className="whitespace-pre-line break-words text-foreground">{w.message}</p>{w.moderationNote && <p className="mt-1 text-[11px] italic text-muted-foreground">“{w.moderationNote}”</p>}</td>
                <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{w.ipAddress || "—"}</td>
                <td className="px-4 py-3 text-xs text-muted-foreground">{new Date(w.createdAt).toLocaleString(locale, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${w.moderationStatus === "HIDDEN" ? "bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200" : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"}`}>
                    {w.moderationStatus === "HIDDEN" ? t.hidden : t.visible}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex items-center gap-1.5">
                    {busy === w.id && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-hidden="true" />}
                    {w.moderationStatus === "HIDDEN" ? (
                      <button type="button" disabled={Boolean(busy)} onClick={() => act(w, "VISIBLE")} className="inline-flex items-center gap-1 rounded-full border border-gold/40 px-3 py-1.5 text-xs font-semibold text-maroon hover:bg-gold/10 disabled:opacity-60"><Eye className="h-3.5 w-3.5" aria-hidden="true" /> {t.show}</button>
                    ) : (
                      <button type="button" disabled={Boolean(busy)} onClick={() => act(w, "HIDDEN")} className="inline-flex items-center gap-1 rounded-full border border-amber-300 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-50 disabled:opacity-60 dark:text-amber-200"><EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> {t.hide}</button>
                    )}
                    <button type="button" disabled={Boolean(busy)} onClick={() => act(w, "DELETE")} className="inline-flex items-center gap-1 rounded-full border border-destructive/30 px-3 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/5 disabled:opacity-60"><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> {t.del}</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <TablePagination page={page} totalPages={totalPages} totalItems={totalItems} pageSize={pageSize} onPageChange={setPage} />
      </div>
    </div>
  );
}
