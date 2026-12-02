import React, { useCallback, useEffect, useRef, useState } from "react";
import { Cake, CheckCircle2, Loader2, Mail, MessageSquareText, RefreshCw, RotateCcw, Send, Save, AlertTriangle } from "lucide-react";
import { Navigate } from "react-router-dom";
import { birthdayGreetingsApi } from "@/api/birthdayGreetingsApi";
import { useAuth } from "@/lib/AuthContext";
import { useLang } from "@/lib/i18n";
import { isSuperAdmin } from "@/lib/admin-access";
import { useToast } from "@/components/ui/use-toast";

// Admin → Birthday Greetings (super admin): the Sangathan's automatic birthday email (with the logo) and SMS /
// WhatsApp to every member on their birthday (to the family head's email / mobile when the member has none, still in
// the member's name). Edit the texts with placeholders, see a live preview, send a test to yourself, choose the hour,
// switch channels on or off, and follow today's greetings.
const COPY = {
  en: {
    title: "Birthday Greetings",
    sub: "On every member's birthday the Sangathan sends a greeting email (with the logo) and an SMS / WhatsApp, in the member's name. A member without an email or mobile is greeted through the family head's.",
    emailOn: "Send greeting email", smsOn: "Send greeting SMS / WhatsApp", hour: "Send from (India time)",
    subject: "Email subject", body: "Email message", sms: "SMS / WhatsApp text", placeholders: "Placeholders",
    placeholderHelp: "{name} = birthday member's name · {firstName} = first name · {sangathan} = the Sangathan's name. Blank line = new paragraph.",
    sample: "Sample name for the preview", preview: "Preview", emailPreview: "Email preview", smsPreview: "SMS / WhatsApp preview",
    save: "Save", saved: "Saved", reset: "Built-in text", test: "Send test email to me", testSent: (to) => `Test email sent to ${to}`, testFailed: "Test email not sent",
    today: "Today's birthdays", noneToday: "No birthdays today.", member: "Member", emailCol: "Email", smsCol: "SMS / WhatsApp",
    toHead: "family head's", sendNow: "Send today's now", sendNowDone: (r) => `Sent ${r.sent}, failed ${r.failed}, skipped ${r.skipped}`,
    status: { WAITING: "Waiting", PENDING: "Sending", SENT: "Sent", FAILED: "Failed", SKIPPED: "Not sent" },
    emailReady: "Email is set up", emailMissing: "Email (SMTP) is not set up on the server: emails will not go out.",
    smsSms: "SMS is set up (DLT template). The SMS text is the approved template; the member's name is filled in.",
    smsWhatsapp: "WhatsApp is set up: the SMS / WhatsApp text below is sent by WhatsApp.",
    smsMissing: "SMS / WhatsApp is not set up on the server. Indian SMS needs a DLT-approved template with an SMS provider (MSG91): set MSG91_SMS_BIRTHDAY_TEMPLATE_ID. Until then only the email goes out.",
    unsaved: "Unsaved changes", loadFailed: "Could not load", hours: (h) => `${String(h).padStart(2, "0")}:00`,
    autoOn: (h) => `Automatic: this server sends the day's greetings every day from ${h}.`,
    autoOff: "Automatic sending is off on this server (it runs only on the live site). \"Send today's now\" still sends to real members.",
    confirmRun: "Send today's birthday greetings now to the real email addresses / mobiles shown below?",
  },
  hi: {
    title: "जन्मदिन बधाई संदेश",
    sub: "हर सदस्य के जन्मदिन पर संगठन की ओर से बधाई ईमेल (लोगो सहित) और SMS / WhatsApp, सदस्य के नाम से। जिस सदस्य का ईमेल या मोबाइल नहीं है, उसे परिवार मुखिया के ईमेल / मोबाइल पर भेजा जाता है।",
    emailOn: "बधाई ईमेल भेजें", smsOn: "बधाई SMS / WhatsApp भेजें", hour: "भेजने का समय (भारत समय)",
    subject: "ईमेल विषय", body: "ईमेल संदेश", sms: "SMS / WhatsApp संदेश", placeholders: "प्लेसहोल्डर",
    placeholderHelp: "{name} = जन्मदिन वाले सदस्य का नाम · {firstName} = पहला नाम · {sangathan} = संगठन का नाम। खाली पंक्ति = नया पैराग्राफ।",
    sample: "पूर्वावलोकन के लिए नमूना नाम", preview: "पूर्वावलोकन", emailPreview: "ईमेल पूर्वावलोकन", smsPreview: "SMS / WhatsApp पूर्वावलोकन",
    save: "सहेजें", saved: "सहेजा गया", reset: "मूल संदेश", test: "मुझे टेस्ट ईमेल भेजें", testSent: (to) => `टेस्ट ईमेल ${to} पर भेजा गया`, testFailed: "टेस्ट ईमेल नहीं गया",
    today: "आज के जन्मदिन", noneToday: "आज किसी का जन्मदिन नहीं है।", member: "सदस्य", emailCol: "ईमेल", smsCol: "SMS / WhatsApp",
    toHead: "परिवार मुखिया का", sendNow: "आज के अभी भेजें", sendNowDone: (r) => `भेजे ${r.sent}, विफल ${r.failed}, नहीं भेजे ${r.skipped}`,
    status: { WAITING: "प्रतीक्षा", PENDING: "भेजा जा रहा", SENT: "भेजा गया", FAILED: "विफल", SKIPPED: "नहीं भेजा" },
    emailReady: "ईमेल सेट है", emailMissing: "सर्वर पर ईमेल (SMTP) सेट नहीं है: ईमेल नहीं जाएँगे।",
    smsSms: "SMS सेट है (DLT टेम्पलेट)। SMS का संदेश स्वीकृत टेम्पलेट वाला ही रहेगा; सदस्य का नाम भरा जाएगा।",
    smsWhatsapp: "WhatsApp सेट है: नीचे का SMS / WhatsApp संदेश WhatsApp से जाएगा।",
    smsMissing: "सर्वर पर SMS / WhatsApp सेट नहीं है। भारत में SMS के लिए SMS प्रदाता (MSG91) के साथ DLT-स्वीकृत टेम्पलेट ज़रूरी है: MSG91_SMS_BIRTHDAY_TEMPLATE_ID सेट करें। तब तक केवल ईमेल जाएगा।",
    unsaved: "बिना सहेजे बदलाव", loadFailed: "लोड नहीं हो सका", hours: (h) => `${String(h).padStart(2, "0")}:00`,
    autoOn: (h) => `स्वचालित: यह सर्वर हर दिन ${h} बजे से उस दिन के बधाई संदेश भेजता है।`,
    autoOff: "इस सर्वर पर स्वचालित भेजना बंद है (यह केवल लाइव साइट पर चलता है)। \"आज के अभी भेजें\" फिर भी असली सदस्यों को भेजता है।",
    confirmRun: "आज के जन्मदिन बधाई संदेश अभी नीचे दिखाए असली ईमेल / मोबाइल पर भेजें?",
  },
};
const TONE = {
  SENT: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200",
  FAILED: "bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-200",
  SKIPPED: "bg-muted text-muted-foreground",
  WAITING: "bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200",
  PENDING: "bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-200",
};
const FIELDS = ["emailEnabled", "smsEnabled", "sendHour", "emailSubject", "emailBody", "smsText"];

export default function AdminBirthdayGreetings() {
  const { user } = useAuth();
  const { lang } = useLang();
  const { toast } = useToast();
  const t = COPY[lang] || COPY.en;
  const superAdmin = isSuperAdmin(user);
  const [settings, setSettings] = useState(null);
  const [form, setForm] = useState(null);
  const [sample, setSample] = useState("राम पाटीदार");
  const [preview, setPreview] = useState(null);
  const [day, setDay] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const previewTimer = useRef(null);

  const loadDay = useCallback(() => birthdayGreetingsApi.day().then(setDay).catch(() => setDay({ people: [] })), []);
  useEffect(() => {
    if (!superAdmin) return;
    birthdayGreetingsApi
      .settings()
      .then((data) => { setSettings(data); setForm(Object.fromEntries(FIELDS.map((key) => [key, data[key]]))); })
      .catch((cause) => setError(`${t.loadFailed}: ${cause.message}`));
    loadDay();
  }, [superAdmin, loadDay, t.loadFailed]);

  // Live preview of the (unsaved) texts, a moment after typing stops.
  useEffect(() => {
    if (!form) return undefined;
    clearTimeout(previewTimer.current);
    previewTimer.current = setTimeout(() => {
      birthdayGreetingsApi.preview({ emailSubject: form.emailSubject, emailBody: form.emailBody, smsText: form.smsText, name: sample }).then(setPreview).catch(() => {});
    }, 400);
    return () => clearTimeout(previewTimer.current);
  }, [form, sample]);

  if (!superAdmin) return <Navigate to="/admin" replace />;
  if (error) return <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</p>;
  if (!form || !settings) return <div className="flex h-64 items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-maroon" /></div>;

  const dirty = FIELDS.some((key) => form[key] !== settings[key]);
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.type === "checkbox" ? event.target.checked : key === "sendHour" ? Number(event.target.value) : event.target.value }));
  const act = async (name, work) => {
    setBusy(name);
    try { await work(); } catch (cause) { toast({ title: cause.message, variant: "destructive" }); } finally { setBusy(""); }
  };
  const save = () => act("save", async () => {
    const data = await birthdayGreetingsApi.save(form);
    setSettings(data);
    setForm(Object.fromEntries(FIELDS.map((key) => [key, data[key]])));
    toast({ title: t.saved });
  });
  const sendTest = () => act("test", async () => {
    const result = await birthdayGreetingsApi.test({ emailSubject: form.emailSubject, emailBody: form.emailBody, smsText: form.smsText, name: sample });
    toast(result.sent ? { title: t.testSent(result.to) } : { title: t.testFailed, description: result.detail, variant: "destructive" });
  });
  const sendNow = () => window.confirm(t.confirmRun) && act("run", async () => {
    const result = await birthdayGreetingsApi.run();
    toast({ title: t.sendNowDone(result) });
    await loadDay();
  });
  const field = "mt-1.5 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus:border-maroon focus:ring-1 focus:ring-maroon";
  const badge = (status, detail, toHead) => (
    <div>
      <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${TONE[status] || TONE.SKIPPED}`}>{t.status[status] || status}</span>
      {detail && <div className="mt-0.5 max-w-[16rem] text-[11px] text-muted-foreground">{detail}</div>}
      {!detail && toHead && <div className="mt-0.5 text-[11px] text-muted-foreground">{t.toHead}</div>}
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 font-display text-3xl font-semibold text-maroon"><Cake className="h-7 w-7 text-gold-dark" aria-hidden="true" /> {t.title}</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{t.sub}</p>
      </div>

      <p data-testid="greeting-automatic" className={`rounded-xl border p-3 text-sm ${settings.automatic ? "border-emerald-300 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200" : "border-border bg-muted/40 text-muted-foreground"}`}>
        {settings.automatic ? t.autoOn(t.hours(settings.sendHour)) : t.autoOff}
      </p>
      <div className="grid gap-3 md:grid-cols-2" role="status" aria-label="channels">
        <p className={`flex items-start gap-2 rounded-xl border p-3 text-sm ${settings.emailConfigured ? "border-emerald-300 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200" : "border-amber-300 bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"}`}>
          {settings.emailConfigured ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}
          <span><Mail className="mr-1 inline h-3.5 w-3.5" />{settings.emailConfigured ? t.emailReady : t.emailMissing}</span>
        </p>
        <p className={`flex items-start gap-2 rounded-xl border p-3 text-sm ${settings.smsChannel ? "border-emerald-300 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200" : "border-amber-300 bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"}`}>
          {settings.smsChannel ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}
          <span><MessageSquareText className="mr-1 inline h-3.5 w-3.5" />{settings.smsChannel === "SMS" ? t.smsSms : settings.smsChannel === "WHATSAPP" ? t.smsWhatsapp : t.smsMissing}</span>
        </p>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="space-y-4 rounded-2xl border border-gold/30 bg-card p-5">
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" className="h-4 w-4" checked={form.emailEnabled} onChange={set("emailEnabled")} /> {t.emailOn}</label>
            <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" className="h-4 w-4" checked={form.smsEnabled} onChange={set("smsEnabled")} /> {t.smsOn}</label>
          </div>
          <label className="block text-sm font-semibold" htmlFor="greet-hour">{t.hour}
            <select id="greet-hour" className={`${field} max-w-[10rem]`} value={form.sendHour} onChange={set("sendHour")}>
              {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{t.hours(h)}</option>)}
            </select>
          </label>
          <label className="block text-sm font-semibold" htmlFor="greet-subject">{t.subject}
            <input id="greet-subject" className={field} maxLength={200} value={form.emailSubject} onChange={set("emailSubject")} />
          </label>
          <label className="block text-sm font-semibold" htmlFor="greet-body">{t.body}
            <textarea id="greet-body" className={`${field} min-h-[14rem] font-[inherit]`} maxLength={5000} value={form.emailBody} onChange={set("emailBody")} />
          </label>
          <label className="block text-sm font-semibold" htmlFor="greet-sms">{t.sms}
            <textarea id="greet-sms" className={`${field} min-h-[5rem]`} maxLength={500} value={form.smsText} onChange={set("smsText")} />
            <span className="mt-1 block text-right text-xs font-normal text-muted-foreground">{form.smsText.length}/500</span>
          </label>
          <p className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground"><strong>{t.placeholders}:</strong> {t.placeholderHelp}</p>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={save} disabled={!dirty || Boolean(busy)} className="inline-flex items-center gap-1.5 rounded-full bg-maroon px-5 py-2.5 text-sm font-semibold text-cream hover:bg-maroon-dark disabled:opacity-50">
              {busy === "save" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {t.save}
            </button>
            <button type="button" onClick={sendTest} disabled={Boolean(busy)} className="inline-flex items-center gap-1.5 rounded-full border border-gold/50 px-4 py-2.5 text-sm font-semibold text-maroon hover:bg-gold/10 disabled:opacity-50">
              {busy === "test" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} {t.test}
            </button>
            <button type="button" onClick={() => setForm((current) => ({ ...current, ...settings.defaults }))} className="inline-flex items-center gap-1.5 rounded-full px-3 py-2.5 text-sm font-semibold text-muted-foreground hover:bg-muted">
              <RotateCcw className="h-4 w-4" /> {t.reset}
            </button>
            {dirty && <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">{t.unsaved}</span>}
          </div>
        </section>

        <section className="space-y-3">
          <label className="block text-sm font-semibold" htmlFor="greet-sample">{t.sample}
            <input id="greet-sample" className={field} maxLength={120} value={sample} onChange={(e) => setSample(e.target.value)} />
          </label>
          <div className="rounded-2xl border border-gold/30 bg-card p-3">
            <div className="px-1 pb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t.emailPreview}</div>
            {preview ? (
              <>
                <div className="mb-2 rounded-lg bg-muted/50 px-3 py-2 text-sm"><span className="text-muted-foreground">{t.subject}: </span><strong data-testid="greeting-subject">{preview.subject}</strong></div>
                <iframe title={t.emailPreview} srcDoc={preview.html} sandbox="" className="h-[34rem] w-full rounded-lg border border-border bg-white" />
              </>
            ) : (
              <div className="flex h-40 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-maroon" /></div>
            )}
          </div>
          <div className="rounded-2xl border border-gold/30 bg-card p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t.smsPreview}</div>
            <p data-testid="greeting-sms" className="mt-2 max-w-sm whitespace-pre-line rounded-2xl rounded-tl-sm bg-emerald-50 px-4 py-3 text-sm text-foreground dark:bg-emerald-950/40">{preview?.sms}</p>
          </div>
        </section>
      </div>

      <section className="rounded-2xl border border-gold/30 bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
          <h2 className="font-display text-lg font-semibold text-maroon">{t.today}{day?.date ? ` · ${day.date}` : ""}</h2>
          <div className="flex gap-2">
            <button type="button" onClick={loadDay} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold hover:bg-muted"><RefreshCw className="h-3.5 w-3.5" /></button>
            <button type="button" onClick={sendNow} disabled={Boolean(busy) || !day?.people?.length} className="inline-flex items-center gap-1.5 rounded-full bg-maroon px-4 py-1.5 text-xs font-semibold text-cream hover:bg-maroon-dark disabled:opacity-50">
              {busy === "run" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />} {t.sendNow}
            </button>
          </div>
        </div>
        {!day ? (
          <div className="flex h-24 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-maroon" /></div>
        ) : day.people.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">{t.noneToday}</p>
        ) : (
          <div className="overflow-x-auto">
            <table aria-label={t.today} className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
                <tr><th className="px-4 py-2">{t.member}</th><th className="px-4 py-2">{t.emailCol}</th><th className="px-4 py-2">{t.smsCol}</th></tr>
              </thead>
              <tbody>
                {day.people.map((person) => (
                  <tr key={person.memberId} className="border-t border-border align-top">
                    <td className="px-4 py-3"><div className="font-medium">{person.name}</div><div className="font-mono text-[11px] text-muted-foreground">{person.familyId}</div></td>
                    <td className="px-4 py-3"><div className="mb-1 text-xs">{person.email || "—"}</div>{badge(person.emailStatus.status, person.emailStatus.detail, person.emailToHead)}</td>
                    <td className="px-4 py-3"><div className="mb-1 text-xs">{person.mobile || "—"}</div>{badge(person.smsStatus.status, person.smsStatus.detail, person.mobileToHead)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
