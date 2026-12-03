import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Award, CheckCircle2, Download, Eye, FileImage, Loader2, Mail, MessageCircle, RotateCcw, Save, Settings2, X, AlertTriangle } from "lucide-react";
import { Navigate } from "react-router-dom";
import { certificateFilename, certificatesApi, pdfToJpg } from "@/api/certificatesApi";
import { saveBlob } from "@/api/sagunCardsApi";
import PdfPages from "@/components/sagun-cards/PdfPages";
import SearchBox from "@/components/admin/SearchBox";
import { VillageFilter, matchesVillage } from "@/components/admin/TableFilters";
import TablePagination from "@/components/admin/TablePagination";
import { useToast } from "@/components/ui/use-toast";
import { useAuth } from "@/lib/AuthContext";
import { isSuperAdmin } from "@/lib/admin-access";
import { useLang } from "@/lib/i18n";
import { useTableControls } from "@/lib/useTableControls";

// Admin → Registration Certificates (super admin): every approved family (in the head's name) and student has a
// membership Registration Certificate. New members get it by email on approval (if switched on). Here the admin views
// it, downloads it as PDF or JPG, emails it again, or shares it by WhatsApp (by the API when set up on the server,
// otherwise with the phone's share sheet / WhatsApp Web), and edits the texts printed on it.
const COPY = {
  en: {
    title: "Registration Certificates",
    sub: "Every approved member's Registration Certificate. New members get it by email on approval; download it as PDF / JPG, email it again or share it by WhatsApp.",
    searchPh: "Search name, family / student ID, email, mobile, village...",
    all: "All", family: "Family", student: "Student", type: "Type",
    thMember: "Member", thNumber: "Registration No.", thDate: "Registered", thContact: "Contact", thSent: "Sent", thActions: "Actions",
    view: "View", pdf: "PDF", jpg: "JPG", email: "Email", whatsapp: "WhatsApp",
    emailed: (to) => `Emailed to ${to}`, notEmailed: "Not emailed", whatsappDone: "Shared on WhatsApp",
    emailSent: (to) => `Certificate emailed to ${to}`, emailFailed: "Email not sent",
    whatsappSent: "Sent by WhatsApp", whatsappShared: "Opened WhatsApp: attach the downloaded JPG and send.",
    waText: (r) => `🎉 नमस्ते ${r.name} जी, निमाड़ पाटीदार संगठन, इंदौर (NPSI) की ओर से आपका पंजीकरण प्रमाणपत्र (${r.number}) संलग्न है। हार्दिक स्वागत एवं शुभकामनाएँ! — www.npsindore.org`,
    noContact: "—", total: (n) => `${n} members`, empty: "No approved members.",
    settings: "Certificate settings", autoEmail: "Email the certificate to every newly approved member",
    certifyLine: "First line", bodyLine1: "Certificate text (line 1)", bodyLine2: "Certificate text (line 2)", signatoryTitle: "Signatory title", signatoryName: "Signatory name (optional)",
    sample: "Sample name", preview: "Preview", save: "Save", saved: "Saved", reset: "Built-in text", close: "Close",
    emailReady: "Email is set up.", emailMissing: "Email (SMTP) is not set up on the server: certificates can't be emailed.",
    waReady: (n) => `WhatsApp API is set up: the certificate is sent directly from ${n}.`,
    waMissing: (n) => `WhatsApp API is not set up: WhatsApp opens with the message and the JPG is downloaded for you to attach. Send it from the Sangathan's WhatsApp ${n} (log in with that number on your phone / WhatsApp Web). With an MSG91 WhatsApp template it will go from ${n} automatically.`,
    failed: "Action failed",
  },
  hi: {
    title: "पंजीकरण प्रमाणपत्र",
    sub: "हर स्वीकृत सदस्य का पंजीकरण प्रमाणपत्र। नए सदस्यों को स्वीकृति पर ईमेल से जाता है; यहाँ से PDF / JPG डाउनलोड करें, फिर से ईमेल करें या WhatsApp पर भेजें।",
    searchPh: "नाम, परिवार / विद्यार्थी आईडी, ईमेल, मोबाइल, गाँव से खोजें...",
    all: "सभी", family: "परिवार", student: "विद्यार्थी", type: "प्रकार",
    thMember: "सदस्य", thNumber: "पंजीकरण संख्या", thDate: "पंजीकरण", thContact: "संपर्क", thSent: "भेजा गया", thActions: "कार्य",
    view: "देखें", pdf: "PDF", jpg: "JPG", email: "ईमेल", whatsapp: "WhatsApp",
    emailed: (to) => `${to} पर ईमेल किया`, notEmailed: "ईमेल नहीं हुआ", whatsappDone: "WhatsApp पर भेजा",
    emailSent: (to) => `प्रमाणपत्र ${to} पर ईमेल किया गया`, emailFailed: "ईमेल नहीं गया",
    whatsappSent: "WhatsApp से भेजा गया", whatsappShared: "WhatsApp खुल गया: डाउनलोड हुई JPG संलग्न करके भेजें।",
    waText: (r) => `🎉 नमस्ते ${r.name} जी, निमाड़ पाटीदार संगठन, इंदौर (NPSI) की ओर से आपका पंजीकरण प्रमाणपत्र (${r.number}) संलग्न है। हार्दिक स्वागत एवं शुभकामनाएँ! — www.npsindore.org`,
    noContact: "—", total: (n) => `${n} सदस्य`, empty: "कोई स्वीकृत सदस्य नहीं।",
    settings: "प्रमाणपत्र सेटिंग", autoEmail: "हर नए स्वीकृत सदस्य को प्रमाणपत्र ईमेल करें",
    certifyLine: "पहली पंक्ति", bodyLine1: "प्रमाणपत्र का पाठ (पंक्ति 1)", bodyLine2: "प्रमाणपत्र का पाठ (पंक्ति 2)", signatoryTitle: "हस्ताक्षरकर्ता का पद", signatoryName: "हस्ताक्षरकर्ता का नाम (वैकल्पिक)",
    sample: "नमूना नाम", preview: "पूर्वावलोकन", save: "सहेजें", saved: "सहेजा गया", reset: "मूल पाठ", close: "बंद करें",
    emailReady: "ईमेल सेट है।", emailMissing: "सर्वर पर ईमेल (SMTP) सेट नहीं है: प्रमाणपत्र ईमेल नहीं हो सकते।",
    waReady: (n) => `WhatsApp API सेट है: प्रमाणपत्र सीधे ${n} से भेजा जाता है।`,
    waMissing: (n) => `WhatsApp API सेट नहीं है: WhatsApp संदेश के साथ खुलेगा और JPG डाउनलोड होगी, उसे संलग्न करें। इसे संगठन के WhatsApp ${n} से भेजें (फ़ोन / WhatsApp Web पर उसी नंबर से लॉगिन करें)। MSG91 WhatsApp टेम्पलेट से यह ${n} से अपने-आप जाएगा।`,
    failed: "कार्रवाई विफल",
  },
};
const TEXT_FIELDS = ["certifyLine", "bodyLine1", "bodyLine2", "signatoryTitle", "signatoryName"];
const holderVillage = (r) => r.village;

export default function AdminCertificates() {
  const { user } = useAuth();
  const { lang } = useLang();
  const { toast } = useToast();
  const t = COPY[lang] || COPY.en;
  const locale = lang === "hi" ? "hi-IN" : "en-IN";
  const superAdmin = isSuperAdmin(user);
  const [rows, setRows] = useState(null);
  const [settings, setSettings] = useState(null);
  const [form, setForm] = useState(null);
  const [kind, setKind] = useState("");
  const [village, setVillage] = useState("");
  const [busy, setBusy] = useState("");
  const [viewing, setViewing] = useState(null); // { title, blob }
  const [showSettings, setShowSettings] = useState(false);
  const [sample, setSample] = useState("राम पाटीदार");

  const load = useCallback(() => certificatesApi.list().then(setRows).catch((e) => { setRows([]); toast({ title: t.failed, description: e.message, variant: "destructive" }); }), [t.failed, toast]);
  useEffect(() => {
    if (!superAdmin) return;
    load();
    certificatesApi.settings().then((data) => { setSettings(data); setForm({ autoEmail: data.autoEmail, ...Object.fromEntries(TEXT_FIELDS.map((k) => [k, data[k] || ""])) }); }).catch(() => {});
  }, [superAdmin, load]);

  const narrowed = useMemo(() => (rows || []).filter((r) => (!kind || r.kind === kind) && matchesVillage(village, r.village)), [rows, kind, village]);
  const { search, setSearch, suggestions, page, setPage, totalPages, totalItems, pageSize, pageItems, filtered } = useTableControls(narrowed, {
    searchFields: ["name", "number", "email", "mobile", "village"],
    pageSize: 20,
  });
  if (!superAdmin) return <Navigate to="/admin" replace />;

  const run = async (key, work) => {
    setBusy(key);
    try { await work(); } catch (e) { toast({ title: t.failed, description: e.message, variant: "destructive" }); } finally { setBusy(""); }
  };
  const view = (row) => run(`view-${row.number}`, async () => setViewing({ title: `${row.name} · ${row.number}`, blob: await certificatesApi.pdf(row) }));
  const downloadPdf = (row) => run(`pdf-${row.number}`, async () => saveBlob(await certificatesApi.pdf(row), certificateFilename(row, "pdf")));
  const downloadJpg = (row) => run(`jpg-${row.number}`, async () => saveBlob(await pdfToJpg(await certificatesApi.pdf(row)), certificateFilename(row, "jpg")));
  const email = (row) => run(`email-${row.number}`, async () => {
    const result = await certificatesApi.email(row);
    toast(result.sent ? { title: t.emailSent(result.to) } : { title: t.emailFailed, description: result.detail, variant: "destructive" });
    await load();
  });
  const whatsapp = (row) => run(`wa-${row.number}`, async () => {
    if (settings?.whatsappConfigured) {
      const result = await certificatesApi.whatsapp(row);
      toast(result.sent ? { title: t.whatsappSent } : { title: t.failed, description: result.detail, variant: "destructive" });
      return load();
    }
    // No WhatsApp API: share the JPG through the phone's share sheet, else download it and open WhatsApp with the text.
    const jpg = await pdfToJpg(await certificatesApi.pdf(row));
    const file = new File([jpg], certificateFilename(row, "jpg"), { type: "image/jpeg" });
    const text = t.waText(row);
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], text }).catch(() => undefined);
    } else {
      saveBlob(jpg, file.name);
      // api.whatsapp.com directly: wa.me's redirect breaks emojis at the start of the text.
      const phone = row.mobile ? `&phone=91${row.mobile}` : "";
      window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}${phone}`, "_blank", "noopener");
      toast({ title: t.whatsappShared });
    }
    await certificatesApi.whatsapp(row, true);
    await load();
  });
  const saveSettings = () => run("save", async () => {
    const data = await certificatesApi.save(form);
    setSettings(data);
    toast({ title: t.saved });
  });
  const preview = () => run("preview", async () => setViewing({ title: t.preview, blob: await certificatesApi.preview({ ...form, name: sample }) }));

  const select = "h-10 rounded-xl border border-border bg-card px-3 text-sm outline-none focus:border-maroon";
  const field = "mt-1.5 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus:border-maroon focus:ring-1 focus:ring-maroon";
  const btn = "inline-flex items-center gap-1 rounded-full border border-gold/40 px-2.5 py-1.5 text-xs font-semibold text-maroon hover:bg-gold/10 disabled:opacity-50";
  const date = (value) => (value ? new Date(value).toLocaleDateString(locale, { day: "2-digit", month: "short", year: "numeric" }) : "—");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 font-display text-3xl font-semibold text-maroon"><Award className="h-7 w-7 text-gold-dark" aria-hidden="true" /> {t.title}</h1>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{t.sub}</p>
        </div>
        <button type="button" onClick={() => setShowSettings((v) => !v)} aria-expanded={showSettings} className="inline-flex items-center gap-1.5 rounded-full border border-gold/50 px-4 py-2 text-sm font-semibold text-maroon hover:bg-gold/10">
          <Settings2 className="h-4 w-4" /> {t.settings}
        </button>
      </div>

      {settings && (
        <div className="grid gap-3 md:grid-cols-2" data-testid="certificate-channels">
          <p className={`flex items-start gap-2 rounded-xl border p-3 text-sm ${settings.emailConfigured ? "border-emerald-300 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200" : "border-amber-300 bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"}`}>
            {settings.emailConfigured ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}
            {settings.emailConfigured ? t.emailReady : t.emailMissing}
          </p>
          <p className={`flex items-start gap-2 rounded-xl border p-3 text-sm ${settings.whatsappConfigured ? "border-emerald-300 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200" : "border-border bg-muted/40 text-muted-foreground"}`}>
            <MessageCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {settings.whatsappConfigured ? t.waReady(settings.whatsappSender || "+91 91798 56878") : t.waMissing(settings.whatsappSender || "+91 91798 56878")}
          </p>
        </div>
      )}

      {showSettings && form && (
        <section className="space-y-3 rounded-2xl border border-gold/30 bg-card p-5" aria-label={t.settings}>
          <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" className="h-4 w-4" checked={form.autoEmail} onChange={(e) => setForm({ ...form, autoEmail: e.target.checked })} /> {t.autoEmail}</label>
          <div className="grid gap-3 md:grid-cols-2">
            {TEXT_FIELDS.map((key) => (
              <label key={key} className={`block text-sm font-semibold ${key.startsWith("body") ? "md:col-span-2" : ""}`} htmlFor={`cert-${key}`}>{t[key]}
                <input id={`cert-${key}`} className={field} maxLength={key.startsWith("body") ? 300 : 200} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
              </label>
            ))}
            <label className="block text-sm font-semibold" htmlFor="cert-sample">{t.sample}
              <input id="cert-sample" className={field} maxLength={120} value={sample} onChange={(e) => setSample(e.target.value)} />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={saveSettings} disabled={Boolean(busy)} className="inline-flex items-center gap-1.5 rounded-full bg-maroon px-5 py-2.5 text-sm font-semibold text-cream hover:bg-maroon-dark disabled:opacity-50">{busy === "save" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {t.save}</button>
            <button type="button" onClick={preview} disabled={Boolean(busy)} className="inline-flex items-center gap-1.5 rounded-full border border-gold/50 px-4 py-2.5 text-sm font-semibold text-maroon hover:bg-gold/10 disabled:opacity-50">{busy === "preview" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />} {t.preview}</button>
            <button type="button" onClick={() => setForm({ ...form, ...settings.defaults })} className="inline-flex items-center gap-1.5 rounded-full px-3 py-2.5 text-sm font-semibold text-muted-foreground hover:bg-muted"><RotateCcw className="h-4 w-4" /> {t.reset}</button>
          </div>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-[240px] flex-1"><SearchBox value={search} onChange={setSearch} suggestions={suggestions} placeholder={t.searchPh} /></div>
        <select aria-label={t.type} className={select} value={kind} onChange={(e) => { setKind(e.target.value); setPage(1); }}>
          <option value="">{t.type}: {t.all}</option>
          <option value="FAMILY">{t.family}</option>
          <option value="STUDENT">{t.student}</option>
        </select>
        <VillageFilter rows={rows || []} getVillage={holderVillage} value={village} onChange={(v) => { setVillage(v); setPage(1); }} />
      </div>
      {rows !== null && <p role="status" className="text-sm text-muted-foreground">{t.total(totalItems)}</p>}

      <div className="overflow-x-auto rounded-2xl border border-gold/30 bg-card">
        <table aria-label={t.title} className="w-full min-w-[1000px] text-left text-sm">
          <thead className="border-b border-border bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3">{t.thMember}</th>
              <th className="px-4 py-3">{t.thNumber}</th>
              <th className="px-4 py-3">{t.thDate}</th>
              <th className="px-4 py-3">{t.thContact}</th>
              <th className="px-4 py-3">{t.thSent}</th>
              <th className="px-4 py-3 text-right">{t.thActions}</th>
            </tr>
          </thead>
          <tbody>
            {rows === null && <tr><td colSpan={6} className="px-4 py-10 text-center"><Loader2 className="mx-auto h-6 w-6 animate-spin text-maroon" /></td></tr>}
            {rows !== null && filtered.length === 0 && <tr><td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">{t.empty}</td></tr>}
            {pageItems.map((r) => {
              const key = r.number;
              return (
                <tr key={`${r.kind}-${key}`} className="border-b border-border align-top last:border-0 hover:bg-muted/30">
                  <td className="px-4 py-3"><div className="font-medium text-foreground">{r.name}</div><div className="text-[11px] text-muted-foreground">{r.kind === "FAMILY" ? t.family : t.student}{r.village ? ` · ${r.village}` : ""}</div></td>
                  <td className="px-4 py-3 font-mono text-xs text-maroon">{r.number}</td>
                  <td className="px-4 py-3 text-muted-foreground">{date(r.date)}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground"><div>{r.mobile || t.noContact}</div>{r.email && <div className="max-w-[200px] truncate">{r.email}</div>}</td>
                  <td className="px-4 py-3 text-xs">
                    <div className={r.emailStatus === "SENT" ? "text-emerald-700 dark:text-emerald-300" : "text-muted-foreground"}>{r.emailStatus === "SENT" ? t.emailed(r.emailedTo) : t.notEmailed}</div>
                    {r.emailStatus && r.emailStatus !== "SENT" && r.emailDetail && <div className="max-w-[220px] text-[11px] text-muted-foreground">{r.emailDetail}</div>}
                    {r.whatsappAt && <div className="text-emerald-700 dark:text-emerald-300">{t.whatsappDone} · {date(r.whatsappAt)}</div>}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex flex-wrap justify-end gap-1.5">
                      <button type="button" className={btn} disabled={Boolean(busy)} onClick={() => view(r)} aria-label={`${t.view} — ${r.name}`}>{busy === `view-${key}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Eye className="h-3.5 w-3.5" />} {t.view}</button>
                      <button type="button" className={btn} disabled={Boolean(busy)} onClick={() => downloadPdf(r)} aria-label={`${t.pdf} — ${r.name}`}>{busy === `pdf-${key}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />} {t.pdf}</button>
                      <button type="button" className={btn} disabled={Boolean(busy)} onClick={() => downloadJpg(r)} aria-label={`${t.jpg} — ${r.name}`}>{busy === `jpg-${key}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileImage className="h-3.5 w-3.5" />} {t.jpg}</button>
                      <button type="button" className={btn} disabled={Boolean(busy) || !r.email} onClick={() => email(r)} aria-label={`${t.email} — ${r.name}`}>{busy === `email-${key}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mail className="h-3.5 w-3.5" />} {t.email}</button>
                      <button type="button" className={`${btn} border-emerald-400 text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300`} disabled={Boolean(busy)} onClick={() => whatsapp(r)} aria-label={`${t.whatsapp} — ${r.name}`}>{busy === `wa-${key}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MessageCircle className="h-3.5 w-3.5" />} {t.whatsapp}</button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <TablePagination page={page} totalPages={totalPages} totalItems={totalItems} pageSize={pageSize} onPageChange={setPage} />
      </div>

      {viewing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setViewing(null)}>
          <div role="dialog" aria-label={viewing.title} className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-card p-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-maroon">{viewing.title}</h2>
              <button type="button" aria-label={t.close} onClick={() => setViewing(null)} className="rounded-full p-1.5 text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>
            </div>
            <PdfPages blob={viewing.blob} label={viewing.title} maxPages={1} />
          </div>
        </div>
      )}
    </div>
  );
}
