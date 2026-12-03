import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { API } from '@/api/endpoints';
import { API_BASE_URL } from '@/api/apiBaseUrl';
import { getRecaptchaToken } from '@/lib/recaptcha';
import { useLang } from '@/lib/i18n';
import { apiFetch } from '@/api/base44Client';
import { normalizeField } from "@/lib/utils";
import FieldError, { focusFirstError } from '@/components/ui/field-error';

const copy = {
  en: {
    contact: 'Send us a message', feedback: 'Share your feedback', note: 'Your message reaches the Sangathan office (Admin → Feedback). We reply by email or phone.',
    name: 'Name (optional)', email: 'Email', mobile: 'Mobile', mobileRequired: 'Mobile number *', mobileMissing: 'Please enter your 10-digit mobile number.', mobileInvalid: 'Enter a valid 10-digit mobile number.', replyHint: 'Give an email or mobile number so we can reply.', type: 'Topic', subject: 'Subject (optional)', message: 'Message *',
    consent: 'I agree that the Sangathan may use these details only to respond to this message.', submit: 'Send message', sent: 'Thank you. Your message has been received. Reference:',
    contactTypes: ['General', 'Membership', 'Events', 'Community services', 'Website help'], feedbackTypes: ['Suggestion', 'Website', 'Events', 'Services', 'Other'],
    error: 'The message could not be sent. Please try again.',
    emailInvalid: 'Enter a valid email address (name@example.com).',
    messageMissing: 'Please write your message (at least 5 characters).',
    consentMissing: 'Tick this box to send your message.',
  },
  hi: {
    contact: 'हमें संदेश भेजें', feedback: 'अपना सुझाव साझा करें', note: 'आपका संदेश संगठन कार्यालय (एडमिन → सुझाव) तक पहुँचता है। हम ईमेल या फ़ोन से उत्तर देते हैं।',
    name: 'नाम (वैकल्पिक)', email: 'ईमेल', mobile: 'मोबाइल', mobileRequired: 'मोबाइल नंबर *', mobileMissing: 'कृपया अपना 10 अंकों का मोबाइल नंबर दें।', mobileInvalid: 'मान्य 10 अंकों का मोबाइल नंबर दें।', replyHint: 'उत्तर देने के लिए ईमेल या मोबाइल नंबर दें।', type: 'विषय-श्रेणी', subject: 'विषय (वैकल्पिक)', message: 'संदेश *',
    consent: 'मैं सहमत हूँ कि संगठन इन विवरणों का उपयोग केवल इस संदेश का उत्तर देने के लिए करे।', submit: 'संदेश भेजें', sent: 'धन्यवाद। आपका संदेश प्राप्त हो गया है। संदर्भ:',
    contactTypes: ['सामान्य', 'सदस्यता', 'कार्यक्रम', 'सामुदायिक सेवाएँ', 'वेबसाइट सहायता'], feedbackTypes: ['सुझाव', 'वेबसाइट', 'कार्यक्रम', 'सेवाएँ', 'अन्य'],
    error: 'संदेश नहीं भेजा जा सका। कृपया फिर प्रयास करें।',
    emailInvalid: 'मान्य ईमेल पता लिखें (name@example.com)।',
    messageMissing: 'कृपया अपना संदेश लिखें (कम से कम 5 अक्षर)।',
    consentMissing: 'संदेश भेजने के लिए यह बॉक्स टिक करें।',
  },
};
const field = 'mt-1 min-h-11 w-full rounded-lg border border-input bg-background px-3 py-2 text-base';
const EMPTY = { name: '', email: '', mobile: '', category: 0, subject: '', message: '', consent: false };

// Public Contact Us / Feedback form: a real message to the Sangathan (saved with member feedback, reCAPTCHA-protected).
export default function PublicMessageForm({ kind }) {
  const { lang } = useLang();
  const t = copy[lang] || copy.en;
  const contact = kind === 'contact';
  const types = contact ? t.contactTypes : t.feedbackTypes;
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Field errors, under each field; a field's message goes once it changes.
  const [fieldErrors, setFieldErrors] = useState({});
  const [reference, setReference] = useState('');
  const set = (key) => (event) => {
    setForm((current) => ({ ...current, [key]: event.target.type === 'checkbox' ? event.target.checked : normalizeField(key, event.target.value) }));
    setFieldErrors((current) => {
      if (!current[key] && !(key === 'email' && current.mobile) && !(key === 'mobile' && current.email)) return current;
      // Contact Us: an email or a mobile is enough, so typing either clears both.
      const next = { ...current, [key]: undefined };
      if (contact && (key === 'email' || key === 'mobile')) { next.email = undefined; next.mobile = undefined; }
      return next;
    });
  };
  const fieldId = (key) => `${kind}-${key}`;
  const bad = (key) => (fieldErrors[key] ? ' field-invalid' : '');
  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setError('');
    // Every problem at once, each under its own field; the cursor goes to the first one.
    const found = {};
    if (contact && !form.email.trim() && !form.mobile.trim()) { found.email = t.replyHint; found.mobile = t.replyHint; }
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) found.email = t.emailInvalid;
    // "Share your feedback" always needs a mobile number (the server checks it too).
    if (!contact && !form.mobile.trim()) found.mobile = t.mobileMissing;
    if (form.mobile.trim() && !/^(\+?91[\s-]?)?[6-9]\d{9}$/.test(form.mobile.trim())) found.mobile = t.mobileInvalid;
    if (form.message.trim().length < 5) found.message = t.messageMissing;
    if (!form.consent) found.consent = t.consentMissing;
    setFieldErrors(found);
    if (Object.keys(found).length) {
      focusFirstError(['email', 'mobile', 'message', 'consent'].filter((key) => found[key]).map(fieldId));
      return;
    }
    setBusy(true);
    try {
      const recaptchaToken = await getRecaptchaToken(`${kind}_message`).catch(() => undefined);
      const response = await apiFetch(`${API_BASE_URL}${API.publicFeedback}`, {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: contact ? 'CONTACT' : 'FEEDBACK', name: form.name, email: form.email, mobile: form.mobile, category: copy.en[contact ? 'contactTypes' : 'feedbackTypes'][form.category], subject: form.subject, message: form.message, consent: true, lang, recaptchaToken }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || t.error);
      setReference(body.reference); setForm(EMPTY);
    } catch (cause) { setError(cause.message || t.error); } finally { setBusy(false); }
  };
  return <section className="mt-10">
    <form className="rounded-xl border border-border bg-card p-5 sm:p-6" onSubmit={submit} noValidate>
      <h2 className="text-xl font-semibold">{contact ? t.contact : t.feedback}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{t.note}</p>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="text-sm" htmlFor={`${kind}-name`}>{t.name}<input id={`${kind}-name`} className={field} maxLength={120} autoComplete="name" value={form.name} onChange={set('name')} /></label>
        <label className="text-sm" htmlFor={`${kind}-type`}>{t.type}<select id={`${kind}-type`} className={field} value={form.category} onChange={(e) => setForm((current) => ({ ...current, category: Number(e.target.value) }))}>{types.map((label, index) => <option key={label} value={index}>{label}</option>)}</select></label>
        <div className={`text-sm${bad('email')}`}><label htmlFor={`${kind}-email`}>{t.email}</label><input id={`${kind}-email`} type="email" className={field} maxLength={254} autoComplete="email" aria-invalid={Boolean(fieldErrors.email)} value={form.email} onChange={set('email')} /><FieldError id={`${kind}-email-error`} message={fieldErrors.email} /></div>
        <div className={`text-sm${bad('mobile')}`}><label htmlFor={`${kind}-mobile`}>{contact ? t.mobile : t.mobileRequired}</label><input id={`${kind}-mobile`} type="tel" inputMode="numeric" pattern="[6-9][0-9]{9}" className={field} maxLength={16} autoComplete="tel" required={!contact} aria-required={!contact} aria-invalid={Boolean(fieldErrors.mobile)} value={form.mobile} onChange={set('mobile')} /><FieldError id={`${kind}-mobile-error`} message={fieldErrors.mobile} /></div>
        {contact && <p className="-mt-2 text-xs text-muted-foreground sm:col-span-2">{t.replyHint}</p>}
        <label className="text-sm sm:col-span-2" htmlFor={`${kind}-subject`}>{t.subject}<input id={`${kind}-subject`} className={field} maxLength={150} value={form.subject} onChange={set('subject')} /></label>
        <div className={`text-sm sm:col-span-2${bad('message')}`}><label htmlFor={`${kind}-message`}>{t.message}</label><textarea id={`${kind}-message`} className={field} rows={5} maxLength={2000} aria-invalid={Boolean(fieldErrors.message)} value={form.message} onChange={set('message')} /><FieldError id={`${kind}-message-error`} message={fieldErrors.message} /></div>
        <div className="sm:col-span-2"><label className="flex items-start gap-3 text-sm leading-relaxed"><input id={`${kind}-consent`} type="checkbox" checked={form.consent} onChange={set('consent')} className="mt-1 h-5 w-5 shrink-0" />{t.consent}</label><FieldError id={`${kind}-consent-error`} message={fieldErrors.consent} /></div>
      </div>
      <button type="submit" disabled={busy} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg bg-maroon px-5 py-3 text-sm font-semibold text-cream disabled:opacity-50">{busy && <Loader2 className="h-4 w-4 animate-spin" />}{t.submit}</button>
      {error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}
      {reference && <p role="status" className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">{t.sent} <b>{reference}</b></p>}
    </form>
  </section>;
}
