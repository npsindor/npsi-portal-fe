import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, Download, Loader2, Upload } from "lucide-react";
import { base44 } from "@/api/base44Client";
import ProfileCompletionCard from "@/components/ProfileCompletionCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLang } from "@/lib/i18n";
import { useAuth } from "@/lib/AuthContext";
import VerifyMobileCard from "@/components/VerifyMobileCard";
import { FEES, fill, regCopy, translateError, UPI } from "@/lib/registration-copy";
import CreatableCombobox from "@/components/CreatableCombobox";
import { INDORE_AREAS, mergeOptions } from "@/lib/native-places";
import VillageCombobox from "@/components/VillageCombobox";
import { indiaToday } from "@/lib/dates";
import { sanitizeMobile } from "@/lib/mobile";
import { REGISTER_EMAIL_KEY } from "@/lib/student-flow";
import FieldError, { focusFirstError } from "@/components/ui/field-error";
import { isSchoolClass, MARITAL_STATUSES, optionLabel, STUDENT_COURSES } from "@/lib/member-options";
import BloodGroupSelect from "@/components/blood/BloodGroupSelect";

// Current address cities (the server takes the same list).
const CITIES = ["Indore", "Ujjain", "Dewas", "Ratlam", "Mandsaur", "Khandwa", "Dhar", "Burhanpur", "Bhopal", "Pune", "Bangalore", "Mumbai", "Hyderabad", "Noida", "Delhi", "Other"];
// Student registration: the local address must be in Indore (district Indore), checked by the server too.
const STUDENT_CITY = "Indore";
const GENDERS = ["Male", "Female", "Other"];
const OTHER = "__other__";
const EMPTY = { firstName: "", lastName: "", gender: "", dob: "", maritalStatus: "", anniversaryDate: "", education: "", bloodGroup: "", becomeDonor: false, mobile: "", email: "", city: "Indore", area: "", address: "", pincode: "", nativeVillage: "" };
const STEP_KEYS = ["stepDetails", "stepAddress", "stepPayment", "stepReview"];
const today = () => indiaToday();
// Same rules as the server: before today, at most 120 years ago, at least 18 years old (member and student:
// students register after 12th).
const MIN_AGE = { FAMILY: 18, STUDENT: 18 };
const yearsAgo = (years, from = today()) => `${String(Number(from.slice(0, 4)) - years).padStart(4, "0")}${from.slice(4)}`;
const validDob = (dob, type) => /^\d{4}-\d{2}-\d{2}$/.test(dob) && dob < today() && dob >= yearsAgo(120) && dob <= yearsAgo(MIN_AGE[type] ?? 0);

const field = "h-11 w-full rounded-xl border border-border bg-background px-3 text-sm outline-none focus:border-primary";

// Dropdown from the admin-managed list, with "Other" to type a value that isn't listed.
function ListOrText({ id, label, value, onChange, options, otherLabel, placeholder, lang, t, inputMode, maxLength, autoComplete = "off" }) {
  const listed = options.some((option) => option.value === value);
  const [typing, setTyping] = useState(Boolean(value) && !listed);
  useEffect(() => {
    if (value && options.length && !options.some((option) => option.value === value)) setTyping(true);
  }, [options, value]);
  const showText = typing || options.length === 0;
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label} *</Label>
      {options.length > 0 && (
        <select
          id={id}
          className={field}
          autoComplete={autoComplete}
          value={showText ? OTHER : value}
          onChange={(e) => {
            const next = e.target.value;
            setTyping(next === OTHER);
            onChange(next === OTHER ? "" : next);
          }}
          required={!showText}
        >
          <option value="">{t.select}</option>
          {options.map((option) => (
            <option key={option.id} value={option.value}>
              {lang === "hi" && option.labelHi ? option.labelHi : option.value}
            </option>
          ))}
          <option value={OTHER}>{otherLabel}</option>
        </select>
      )}
      {showText && (
        <Input
          id={options.length ? `${id}-text` : id}
          aria-label={options.length ? placeholder : undefined}
          className="h-11"
          placeholder={placeholder}
          autoComplete={autoComplete}
          value={value}
          inputMode={inputMode}
          maxLength={maxLength}
          onChange={(e) => onChange(e.target.value)}
          required
        />
      )}
    </div>
  );
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// After the first registration of an account without an email: the code sent to the email typed on the form confirms
// it (the same code as Settings → Email); "Later" leaves it for Settings.
function EmailConfirmBox({ email, sent, t, lang, onConfirmed }) {
  const [code, setCode] = useState("");
  const [state, setState] = useState(sent ? "code" : "notSent"); // code | done | later | notSent
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const confirm = async (e) => {
    e.preventDefault();
    setError("");
    if (!/^\d{6}$/.test(code.trim())) return setError(t.errEmailCode);
    setBusy(true);
    try {
      await base44.auth.confirmEmailChange({ code: code.trim() });
      setState("done");
      onConfirmed?.();
    } catch (err) {
      setError(translateError(err.message, lang));
    } finally {
      setBusy(false);
    }
  };
  const resend = async () => {
    setError("");
    setNote("");
    setBusy(true);
    try {
      await base44.auth.requestEmailChange({ email });
      setNote(fill(t.emailConfirmText, { email }));
    } catch (err) {
      setError(translateError(err.message, lang));
    } finally {
      setBusy(false);
    }
  };
  if (state === "later") return null;
  if (state === "done")
    return (
      <p data-testid="email-confirmed" className="mt-4 rounded-lg bg-green-50 p-3 text-sm font-medium text-green-800 dark:bg-green-950/40 dark:text-green-300">
        {t.emailConfirmed}
      </p>
    );
  if (state === "notSent")
    return <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">{fill(t.emailConfirmNotSent, { email })}</p>;
  return (
    <form onSubmit={confirm} noValidate data-testid="email-confirm" className="mx-auto mt-5 max-w-sm space-y-3 rounded-xl border border-border p-4 text-left">
      <h3 className="font-semibold">{t.emailConfirmTitle}</h3>
      <p className="text-sm text-muted-foreground">{note || fill(t.emailConfirmText, { email })}</p>
      <div className="space-y-1">
        <Label htmlFor="reg-email-code">{t.emailCode}</Label>
        <Input id="reg-email-code" className="h-11 tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="••••••"
          value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} aria-invalid={Boolean(error)} />
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}{t.emailConfirm}</Button>
        <Button type="button" variant="ghost" disabled={busy} onClick={resend}>{t.emailResend}</Button>
        <Button type="button" variant="ghost" onClick={() => setState("later")}>{t.emailLater}</Button>
      </div>
    </form>
  );
}

function Wizard({ initial, onDone, t, lang, regType = "FAMILY" }) {
  const editing = Boolean(initial?.id);
  // A resubmission keeps its own type; a new registration uses the page's type (?type=student → STUDENT, ₹100).
  const type = initial?.type || regType;
  const student = type === "STUDENT";
  const { refreshUser, user } = useAuth();
  // Both contacts are asked on the registration (owner, 2026-12-07): the account's own are shown as they are, a missing
  // one is typed here (an email sign-up gives its mobile, a mobile sign-up its email, which then gets a code).
  const ownMobile = String(user?.phone || "").replace(/\D/g, "").slice(-10);
  const needsMobile = !/^[6-9]\d{9}$/.test(ownMobile);
  const ownEmail = String(user?.email || "").trim();
  const needsEmail = !ownEmail;
  // A student registers with their local Indore address (district Indore); an older one elsewhere is entered again.
  const [form, setForm] = useState(() => {
    const start = { ...EMPTY, ...(initial?.form || {}) };
    // The email typed beside the mobile on Register → Login (CodeLogin's register mode).
    if (!start.email) {
      try {
        start.email = sessionStorage.getItem(REGISTER_EMAIL_KEY) || "";
      } catch {
        /* storage off */
      }
    }
    return student && start.city !== STUDENT_CITY ? { ...start, city: STUDENT_CITY, area: "", address: "", pincode: "" } : start;
  });
  const [step, setStep] = useState(0);
  const [areas, setAreas] = useState([]);
  const [pincodes, setPincodes] = useState([]);
  const [screenshot, setScreenshot] = useState(null); // { fileId, preview }
  const [utr, setUtr] = useState(initial?.payment?.utr || "");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);
  const needsNewScreenshot = !editing || initial?.payment?.status === "REJECTED" || !initial?.payment;
  // Field errors, shown under each field: set on Next / Submit, a field's message goes away once it is changed.
  const [errors, setErrors] = useState({});
  const set = (key) => (value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  };

  useEffect(() => {
    if (form.city === "Other") {
      setAreas([]);
      setPincodes([]);
      return;
    }
    base44.addressOptions.list("AREA", form.city).then(setAreas).catch(() => setAreas([]));
    base44.addressOptions.list("PINCODE", form.city).then(setPincodes).catch(() => setPincodes([]));
  }, [form.city]);
  useEffect(() => () => screenshot?.preview && URL.revokeObjectURL(screenshot.preview), [screenshot]);

  const amount = FEES[type] || 0;
  // The problems on one step, field by field (key → message), in the order of the form.
  const stepErrors = (index) => {
    const e = {};
    if (index === 0) {
      if (!form.firstName.trim()) e.firstName = t.errFirstName;
      if (!form.lastName.trim()) e.lastName = t.errLastName;
      if (needsMobile && !/^[6-9]\d{9}$/.test(form.mobile)) e.mobile = t.errMobile;
      if (needsEmail && !EMAIL_RE.test(form.email.trim())) e.email = t.errEmail;
      if (!form.gender) e.gender = t.errGender;
      if (!validDob(form.dob, type)) e.dob = form.dob ? t[`dobRule${type}`] : t.errDob;
      if (type === "STUDENT") {
        if (!form.education.trim()) e.education = t.errEducation;
        else if (isSchoolClass(form.education)) e.education = t.educationAfter12;
      } else if (!form.maritalStatus) e.maritalStatus = t.errMarital;
      else if (form.maritalStatus === "MARRIED" && form.anniversaryDate && (form.anniversaryDate > today() || form.anniversaryDate < "1900-01-01"))
        e.anniversaryDate = t.errAnniversary;
      else if (form.maritalStatus === "MARRIED" && form.anniversaryDate && form.dob && form.anniversaryDate < form.dob) e.anniversaryDate = t.errAnniversaryBeforeDob;
      if (!form.bloodGroup) e.bloodGroup = t.errBloodGroup;
    }
    if (index === 1) {
      if (student ? form.city !== STUDENT_CITY : !form.city) e.city = t.errCity;
      if (!form.area.trim()) e.area = t.errArea;
      if (!form.address.trim()) e.address = t.errAddress;
      if (!/^[1-9]\d{5}$/.test(form.pincode)) e.pincode = t.errPincode;
      if (!form.nativeVillage.trim()) e.nativeVillage = t.errVillage;
    }
    if (index === 2 && needsNewScreenshot && !screenshot?.fileId) e.screenshot = t.screenshotNeeded;
    if (index === 3 && !agree) e.agree = t.errAgree;
    return e;
  };
  const FIELD_IDS = { firstName: "reg-first", lastName: "reg-last", gender: "reg-gender", dob: "reg-dob", education: "reg-education", maritalStatus: "reg-marital", anniversaryDate: "reg-anniversary", bloodGroup: "reg-blood", mobile: "reg-mobile", email: "reg-email", city: "reg-city", area: "reg-area", address: "reg-address", pincode: "reg-pincode", nativeVillage: "reg-village", screenshot: "reg-screenshot", agree: "reg-agree" };
  const showErrors = (found) => {
    setErrors(found);
    focusFirstError(Object.keys(found).map((key) => FIELD_IDS[key]));
  };
  const err = (key) => <FieldError id={`${FIELD_IDS[key]}-error`} message={errors[key]} />;
  const bad = (key) => (errors[key] ? " field-invalid" : "");
  const validStep = (index) => {
    if (index === 0)
      return (
        form.firstName.trim() &&
        form.lastName.trim() &&
        form.gender &&
        validDob(form.dob, type) &&
        (type === "STUDENT" ? form.education.trim() && !isSchoolClass(form.education) : form.maritalStatus) &&
        form.bloodGroup &&
        (!needsMobile || /^[6-9]\d{9}$/.test(form.mobile)) &&
        (!needsEmail || EMAIL_RE.test(form.email.trim()))
      );
    if (index === 1) return (student ? form.city === STUDENT_CITY : form.city) && form.area.trim() && form.address.trim() && /^[1-9]\d{5}$/.test(form.pincode) && form.nativeVillage.trim();
    if (index === 2) return !needsNewScreenshot || screenshot?.fileId;
    return agree;
  };

  const upload = async (file) => {
    if (!file) return;
    setError("");
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 5 * 1024 * 1024)
      return setError(translateError("Payment screenshot must be a JPG, PNG or WEBP image of at most 5 MB.", lang));
    setBusy(true);
    try {
      const { fileId } = await base44.registrations.uploadScreenshot(file);
      setScreenshot({ fileId, preview: URL.createObjectURL(file) });
      setErrors((current) => ({ ...current, screenshot: undefined }));
    } catch (err) {
      setError(translateError(err.message, lang));
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    const found = stepErrors(3);
    if (Object.keys(found).length) return showErrors(found);
    setBusy(true);
    try {
      const { maritalStatus, education, anniversaryDate, ...rest } = form;
      // The anniversary only for a married applicant (optional).
      const extra =
        type === "STUDENT" ? { education: education.trim() } : { maritalStatus, anniversaryDate: maritalStatus === "MARRIED" ? anniversaryDate || null : null };
      const { mobile, email, ...fields } = rest;
      const body = { type, ...fields, ...extra, ...(needsMobile ? { mobile } : {}), ...(needsEmail ? { email: email.trim().toLowerCase() } : {}), becomeDonor: Boolean(rest.becomeDonor), screenshotFileId: screenshot?.fileId || undefined, utr: utr.trim() || undefined, lang };
      const result = editing ? await base44.registrations.resubmit(initial.id, body) : await base44.registrations.submit(body);
      setDone(result);
      try {
        sessionStorage.removeItem(REGISTER_EMAIL_KEY);
      } catch {
        /* storage off */
      }
      // The account is now a Student / Family Member account: reload it so the menu shows that portal's pages.
      refreshUser?.();
    } catch (err) {
      setError(translateError(err.message, lang));
    } finally {
      setBusy(false);
    }
  };

  if (done)
    return (
      <section className="rounded-2xl border border-border bg-card p-6 text-center" role="status">
        <CheckCircle2 className="mx-auto h-12 w-12 text-green-600" aria-hidden="true" />
        <h2 className="mt-3 text-xl font-semibold">{t.submittedTitle}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{fill(t.submittedText, { id: done.applicationId })}</p>
        {done.emailToConfirm && <EmailConfirmBox email={done.emailToConfirm} sent={done.emailCodeSent} t={t} lang={lang} onConfirmed={refreshUser} />}
        <Button className="mt-5" onClick={onDone}>
          {t.continue}
        </Button>
      </section>
    );

  return (
    <form id="registration-wizard" onSubmit={submit} className="rounded-2xl border border-border bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">
          {t[type]} · ₹{amount}
        </h2>
      </div>
      <ol className="mt-4 grid grid-cols-4 gap-2 text-xs font-medium">
        {STEP_KEYS.map((key, index) => (
          <li key={key}>
            <div className={`h-1.5 rounded-full ${index <= step ? "bg-primary" : "bg-muted"}`} />
            <span className={`mt-1 block truncate ${index === step ? "text-primary" : "text-muted-foreground"}`} aria-current={index === step ? "step" : undefined}>
              {index + 1}. {t[key]}
            </span>
          </li>
        ))}
      </ol>
      {error && (
        <div role="alert" className="mt-4 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <div className="mt-5 space-y-4">
        {step === 0 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className={`space-y-2${bad("firstName")}`}>
              <Label htmlFor="reg-first">{t.firstName} *</Label>
              <Input id="reg-first" className="h-11" autoComplete="given-name" maxLength={100} value={form.firstName} onChange={(e) => set("firstName")(e.target.value)} aria-invalid={Boolean(errors.firstName)} aria-describedby={errors.firstName ? "reg-first-error" : undefined} required />
              {err("firstName")}
            </div>
            <div className={`space-y-2${bad("lastName")}`}>
              <Label htmlFor="reg-last">{t.lastName} *</Label>
              <Input id="reg-last" className="h-11" autoComplete="family-name" maxLength={100} value={form.lastName} onChange={(e) => set("lastName")(e.target.value)} aria-invalid={Boolean(errors.lastName)} aria-describedby={errors.lastName ? "reg-last-error" : undefined} required />
              {err("lastName")}
            </div>
            {/* Both contacts together (owner, 2026-12-07): the account's own shown as they are, a missing one typed here. */}
            <fieldset data-testid="reg-contacts" className="grid gap-4 rounded-xl border border-border bg-muted/20 p-4 sm:col-span-2 sm:grid-cols-2">
              <legend className="px-1 text-sm font-semibold">{t.contactDetails}</legend>
              <div className={`space-y-2${bad("mobile")}`}>
                <Label htmlFor="reg-mobile">{t.mobile} *</Label>
                {needsMobile ? (
                  <Input id="reg-mobile" className="h-11" type="tel" inputMode="numeric" autoComplete="tel" maxLength={16} placeholder="9876543210"
                    value={form.mobile} onChange={(e) => set("mobile")(sanitizeMobile(e.target.value))} aria-invalid={Boolean(errors.mobile)} required />
                ) : (
                  <Input id="reg-mobile" className="h-11 bg-muted/50" type="tel" value={ownMobile} readOnly aria-readonly="true" />
                )}
                {errors.mobile ? err("mobile") : <p className="text-xs text-muted-foreground">{needsMobile ? t.regMobileHint : t.regMobileOwn}</p>}
              </div>
              <div className={`space-y-2${bad("email")}`}>
                <Label htmlFor="reg-email">{t.email} *</Label>
                {needsEmail ? (
                  <Input id="reg-email" className="h-11" type="email" inputMode="email" autoComplete="email" maxLength={255} placeholder="you@example.com"
                    value={form.email} onChange={(e) => set("email")(e.target.value)} aria-invalid={Boolean(errors.email)} required />
                ) : (
                  <Input id="reg-email" className="h-11 bg-muted/50" type="email" value={ownEmail} readOnly aria-readonly="true" />
                )}
                {errors.email ? err("email") : <p className="text-xs text-muted-foreground">{needsEmail ? t.regEmailHint : t.regEmailOwn}</p>}
              </div>
            </fieldset>
            <div className={`space-y-2${bad("gender")}`}>
              <Label htmlFor="reg-gender">{t.gender} *</Label>
              <select id="reg-gender" className={field} value={form.gender} onChange={(e) => set("gender")(e.target.value)} aria-invalid={Boolean(errors.gender)} required>
                <option value="">{t.select}</option>
                {GENDERS.map((g) => (
                  <option key={g} value={g}>
                    {t[g]}
                  </option>
                ))}
              </select>
              {err("gender")}
            </div>
            <div className={`space-y-2${bad("dob")}`}>
              <Label htmlFor="reg-dob">{t.dob} *</Label>
              <Input
                id="reg-dob"
                type="date"
                className="h-11"
                max={yearsAgo(MIN_AGE[type] ?? 0)}
                min={yearsAgo(120)}
                value={form.dob}
                onChange={(e) => set("dob")(e.target.value)}
                aria-describedby={errors.dob ? "reg-dob-error" : "reg-dob-rule"}
                aria-invalid={Boolean(errors.dob)}
                required
              />
              {errors.dob ? err("dob") : (
                <p id="reg-dob-rule" className={`text-xs ${form.dob && !validDob(form.dob, type) ? "text-destructive" : "text-muted-foreground"}`}>
                  {t[`dobRule${type}`]}
                </p>
              )}
            </div>
            {type === "STUDENT" ? (
              <div className={`sm:col-span-2${bad("education")}`}>
                <CreatableCombobox
                  id="reg-education"
                  label={t.education}
                  value={form.education}
                  onChange={set("education")}
                  options={STUDENT_COURSES}
                  lang={lang}
                  t={t}
                />
                {errors.education ? err("education") : (
                  <p className={`mt-1 text-xs ${isSchoolClass(form.education) ? "text-destructive" : "text-muted-foreground"}`} role={isSchoolClass(form.education) ? "alert" : undefined}>
                    {isSchoolClass(form.education) ? t.educationAfter12 : t.educationHint}
                  </p>
                )}
              </div>
            ) : (
              <div className={`space-y-2${bad("maritalStatus")}`}>
                <Label htmlFor="reg-marital">{t.maritalStatus} *</Label>
                <select id="reg-marital" className={field} value={form.maritalStatus} onChange={(e) => set("maritalStatus")(e.target.value)} aria-invalid={Boolean(errors.maritalStatus)} required>
                  <option value="">{t.select}</option>
                  {MARITAL_STATUSES.map((o) => (
                    <option key={o.value} value={o.value}>
                      {lang === "hi" ? o.hi : o.en}
                    </option>
                  ))}
                </select>
                {err("maritalStatus")}
              </div>
            )}
            {type !== "STUDENT" && form.maritalStatus === "MARRIED" && (
              <div className={`space-y-2${bad("anniversaryDate")}`}>
                <Label htmlFor="reg-anniversary">{t.anniversaryDate}</Label>
                <Input id="reg-anniversary" className="h-11" type="date" min={form.dob || "1900-01-01"} max={today()} value={form.anniversaryDate || ""}
                  onChange={(e) => set("anniversaryDate")(e.target.value)} aria-invalid={Boolean(errors.anniversaryDate)} />
                {errors.anniversaryDate ? err("anniversaryDate") : <p className="text-xs text-muted-foreground">{t.anniversaryHint}</p>}
              </div>
            )}
            <div className={`space-y-2${bad("bloodGroup")}`}>
              <Label htmlFor="reg-blood">{t.bloodGroup} *</Label>
              <BloodGroupSelect id="reg-blood" value={form.bloodGroup || ""} onChange={set("bloodGroup")} placeholder={t.select} aria-describedby="reg-blood-hint" aria-invalid={Boolean(errors.bloodGroup)} className="rounded-xl" required />
              {errors.bloodGroup ? err("bloodGroup") : <p id="reg-blood-hint" className="text-xs text-muted-foreground">{t.bloodGroupHint}</p>}
            </div>
            {/* Optional: on approval the applicant joins the Blood Donor list with only their name and mobile. */}
            <label htmlFor="reg-donor" className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50/60 p-3 text-sm dark:border-red-900 dark:bg-red-950/30 sm:col-span-2">
              <input id="reg-donor" type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={Boolean(form.becomeDonor)} onChange={(e) => set("becomeDonor")(e.target.checked)} />
              <span>
                <span className="font-semibold text-foreground">🩸 {t.becomeDonor}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{t.becomeDonorHint}</span>
              </span>
            </label>
          </div>
        )}

        {step === 1 && (
          <>
            <h3 className="font-semibold">{student ? t.localAddressIndore : t.currentAddress}</h3>
            {student && <p className="rounded-lg bg-muted p-3 text-xs text-muted-foreground">{t.studentIndoreHint}</p>}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className={`space-y-2${bad("city")}`}>
                <Label htmlFor="reg-city">{t.city} *</Label>
                <select
                  id="reg-city"
                  className={field}
                  autoComplete="address-level2"
                  value={form.city}
                  onChange={(e) => setForm((current) => ({ ...current, city: e.target.value, area: "", pincode: "" }))}
                  disabled={student}
                  required
                >
                  {(student ? [STUDENT_CITY] : CITIES).map((city) => (
                    <option key={city} value={city}>
                      {city === "Other" ? t.OtherCity : t[city]}
                    </option>
                  ))}
                </select>
                {err("city")}
              </div>
              <div className={bad("area").trim() || undefined}>
              <CreatableCombobox
                key={`area-${form.city}`}
                id="reg-area"
                label={t.area}
                value={form.area}
                onChange={set("area")}
                options={mergeOptions(areas, form.city === "Indore" ? INDORE_AREAS : [])}
                lang={lang}
                t={t}
                autoComplete="address-level3"
              />
              {err("area")}
              </div>
              <div className={`space-y-2 sm:col-span-2${bad("address")}`}>
                <Label htmlFor="reg-address">{t.address} *</Label>
                <Input id="reg-address" className="h-11" autoComplete="street-address" maxLength={500} value={form.address} onChange={(e) => set("address")(e.target.value)} aria-invalid={Boolean(errors.address)} required />
                {err("address")}
              </div>
              <div className={bad("pincode").trim() || undefined}>
              <ListOrText
                key={`pin-${form.city}`}
                id="reg-pincode"
                label={t.pincode}
                value={form.pincode}
                onChange={(value) => set("pincode")(value.replace(/\D/g, "").slice(0, 6))}
                options={pincodes}
                otherLabel={t.areaOther}
                placeholder={t.typePincode}
                lang={lang}
                t={t}
                inputMode="numeric"
                maxLength={6}
                autoComplete="postal-code"
              />
              {err("pincode")}
              </div>
            </div>
            <h3 className="pt-2 font-semibold">{t.nativeAddress}</h3>
            <div className={bad("nativeVillage").trim() || undefined}>
              <VillageCombobox id="reg-village" label={t.nativeVillage} value={form.nativeVillage} onChange={set("nativeVillage")} lang={lang} required />
              {err("nativeVillage")}
            </div>
          </>
        )}

        {step === 2 && (
          <div className="grid gap-5 md:grid-cols-2">
            <div className="text-center">
              <h3 className="font-semibold">{fill(t.payTitle, { amount })}</h3>
              <img src="/upi-qr.png" alt={`UPI QR — ${UPI.payee} — ${UPI.id}`} className="mx-auto mt-3 w-full max-w-[260px] rounded-xl border border-border" width="447" height="566" />
              <p className="mt-2 text-sm">
                {t.payee}: <strong>{UPI.payee}</strong>
                <br />
                {t.upiId}: <strong className="select-all">{UPI.id}</strong>
              </p>
              <a href="/upi-qr.png" download="NPS-Indore-UPI-QR.png" className="mt-3 inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-medium hover:border-primary">
                <Download className="h-4 w-4" aria-hidden="true" />
                {t.downloadQr}
              </a>
            </div>
            <div className="space-y-4">
              <p className="rounded-xl bg-primary/5 p-3 text-sm">{fill(t.payHow, { amount })}</p>
              {editing && !needsNewScreenshot && <p className="text-sm text-muted-foreground">{t.uploaded} ✓</p>}
              <div className={`space-y-2${bad("screenshot")}`}>
                <Label htmlFor="reg-screenshot">
                  {t.screenshot} {needsNewScreenshot ? "*" : ""}
                </Label>
                <label
                  htmlFor="reg-screenshot"
                  className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border p-4 text-center text-sm hover:border-primary"
                >
                  {screenshot ? (
                    <img src={screenshot.preview} alt={t.uploaded} className="max-h-48 rounded-lg" />
                  ) : (
                    <Upload className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
                  )}
                  <span>{busy ? t.uploading : screenshot ? `${t.uploaded} · ${t.replace}` : t.screenshotHint}</span>
                </label>
                <input id="reg-screenshot" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={(e) => upload(e.target.files?.[0])} />
                {err("screenshot")}
              </div>
              <div className="space-y-2">
                <Label htmlFor="reg-utr">{t.utr}</Label>
                <Input id="reg-utr" className="h-11" maxLength={40} value={utr} onChange={(e) => setUtr(e.target.value.replace(/[^0-9A-Za-z]/g, ""))} />
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3">
            <h3 className="font-semibold">{t.reviewTitle}</h3>
            <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              {[
                [t.application, t[type]],
                [t.firstName, `${form.firstName} ${form.lastName}`],
                [t.gender, t[form.gender]],
                [t.dob, form.dob],
                type === "STUDENT" ? [t.education, form.education] : [t.maritalStatus, optionLabel(MARITAL_STATUSES, form.maritalStatus, lang)],
                ...(type !== "STUDENT" && form.maritalStatus === "MARRIED" && form.anniversaryDate ? [[t.anniversaryDate, form.anniversaryDate]] : []),
                [t.bloodGroup, form.bloodGroup],
                [t.mobile, needsMobile ? form.mobile : ownMobile],
                [t.email, needsEmail ? form.email.trim().toLowerCase() : ownEmail],
                [t.becomeDonorShort, form.becomeDonor ? t.yes : t.no],
                [t.currentAddress, `${form.address}, ${form.area}, ${form.city === "Other" ? t.OtherCity : t[form.city]} - ${form.pincode}`],
                [t.nativeVillage, form.nativeVillage],
                [t.payment, `₹${amount}${utr ? ` · UTR ${utr}` : ""}`],
              ].map(([label, value]) => (
                <div key={label} className="border-b border-border pb-2">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="font-medium break-words">{value}</dd>
                </div>
              ))}
            </dl>
            <label className="flex items-start gap-2 text-sm">
              <input id="reg-agree" type="checkbox" className="mt-1" checked={agree} onChange={(e) => { setAgree(e.target.checked); setErrors((c) => ({ ...c, agree: undefined })); }} required />
              <span>{t.declaration}</span>
            </label>
            {err("agree")}
          </div>
        )}
      </div>

      <div className="mt-6 flex flex-wrap justify-between gap-3">
        <Button type="button" variant="outline" disabled={step === 0 || busy} onClick={() => setStep((s) => s - 1)}>
          {t.back}
        </Button>
        {step < 3 ? (
          <Button
            type="button"
            disabled={busy}
            onClick={() => {
              setError("");
              const found = stepErrors(step);
              if (!Object.keys(found).length && validStep(step)) {
                setErrors({});
                return setStep((s) => s + 1);
              }
              if (Object.keys(found).length) showErrors(found);
              else setError(t.fillRequired);
            }}
          >
            {t.next}
          </Button>
        ) : (
          <Button type="submit" disabled={busy}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            {busy ? t.submitting : editing ? t.resubmit : t.submit}
          </Button>
        )}
      </div>
    </form>
  );
}

function StatusCard({ registration, t, onResubmit }) {
  const [shot, setShot] = useState("");
  const payment = registration.payment;
  const paymentLabel = payment ? (payment.status === "REJECTED" ? t.PAY_REJECTED : t[payment.status] || payment.status) : "—";
  const tone = (status) =>
    ["APPROVED", "VERIFIED", "SUCCESS"].includes(status)
      ? "bg-green-100 text-green-800"
      : ["REJECTED", "CORRECTION_REQUIRED"].includes(status)
        ? "bg-red-100 text-red-800"
        : status === "REFUNDED"
          ? "bg-slate-200 text-slate-800"
          : "bg-amber-100 text-amber-900";
  useEffect(() => () => shot && URL.revokeObjectURL(shot), [shot]);
  return (
    <article className="rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">
          {t[registration.type]} · {registration.applicationId}
        </h2>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${tone(registration.status)}`}>{t[registration.status] || registration.status}</span>
      </div>
      {registration.resultId && <p className="mt-2 text-sm font-medium">{fill(t.approvedId, { id: registration.resultId })}</p>}
      <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">{t.payment}</dt>
          <dd>
            ₹{payment?.amount ?? FEES[registration.type]} · <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${tone(payment?.status)}`}>{paymentLabel}</span>
          </dd>
        </div>
        {(registration.adminRemarks || payment?.adminRemarks) && (
          <div className="sm:col-span-2">
            <dt className="text-muted-foreground">{t.remarks}</dt>
            <dd className="whitespace-pre-line break-words">{[payment?.adminRemarks, registration.adminRemarks].filter(Boolean).join("\n")}</dd>
          </div>
        )}
      </dl>
      <div className="mt-4 flex flex-wrap gap-2">
        {registration.canResubmit && <Button onClick={() => onResubmit(registration)}>{t.fixAndResubmit}</Button>}
        {payment?.hasScreenshot && (
          <Button
            variant="outline"
            onClick={() =>
              base44.registrations
                .screenshot(payment.id)
                .then((blob) => setShot(URL.createObjectURL(blob)))
                .catch(() => undefined)
            }
          >
            {t.viewScreenshot}
          </Button>
        )}
      </div>
      {shot && <img src={shot} alt={t.screenshot} className="mt-3 max-h-80 rounded-lg border border-border" />}
    </article>
  );
}

export default function PortalRegistration() {
  const { lang } = useLang();
  // A new registration needs a verified mobile (an email sign-up verifies it here first).
  const { user, checkUserAuth } = useAuth();
  const t = regCopy[lang];
  const [state, setState] = useState({ loading: true, data: null, error: "" });
  const [editing, setEditing] = useState(null); // null: not open, {} new, or a registration to fix
  const [params] = useSearchParams();
  const regType = params.get("type") === "student" ? "STUDENT" : "FAMILY";
  const fromStudent = params.get("from") === "student";

  const load = useCallback(() => {
    setState((current) => ({ ...current, loading: true }));
    base44.registrations
      .mine()
      .then((data) => setState({ loading: false, data, error: "" }))
      .catch((err) => setState({ loading: false, data: null, error: translateError(err.message, lang) }));
  }, [lang]);
  useEffect(load, [load]);

  const registrations = useMemo(() => state.data?.registrations ?? [], [state.data]);
  const familyRegistrations = registrations.filter((r) => r.type === regType);
  const open = familyRegistrations.filter((r) => r.status !== "REJECTED");
  const showWizard = editing !== null || (!state.loading && !state.error && open.length === 0);
  // A student becomes a member by registering (₹500) with their student details filled in; after approval
  // the server moves the student record into the new family.
  const studentRegistration = registrations.find((r) => r.type === "STUDENT" && r.status !== "REJECTED");
  const hasMemberRegistration = registrations.some((r) => r.type === "FAMILY" && r.status !== "REJECTED");
  const canBecomeMember = studentRegistration?.status === "APPROVED" && !hasMemberRegistration;
  const studentPrefill = regType === "FAMILY" && fromStudent && studentRegistration ? { type: "FAMILY", form: studentRegistration.form } : null;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold">{regType === "STUDENT" ? t.STUDENT : t.regTitle}</h1>
        <p className="text-sm text-muted-foreground">{t.regSub}</p>
      </div>
      {state.data?.completion && <ProfileCompletionCard completion={state.data.completion} compact />}
      <VerifyMobileCard user={user} onVerified={checkUserAuth} dismissible />
      {state.loading && <p role="status">{t.loading}</p>}
      {state.error && (
        <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          {state.error}
        </p>
      )}
      {!showWizard &&
        familyRegistrations.map((registration) => (
          <StatusCard key={registration.id} registration={registration} t={t} onResubmit={(r) => setEditing(r)} />
        ))}
      {regType === "STUDENT" && canBecomeMember && (
        <section className="rounded-2xl border border-gold/50 bg-gold/10 p-5">
          <h2 className="font-semibold">{t.becomeMemberTitle}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{fill(t.becomeMemberText, { amount: FEES.FAMILY })}</p>
          <Button asChild className="mt-3">
            <Link to="/portal/registration?type=family&from=student">{t.becomeMember}</Link>
          </Button>
        </section>
      )}
      {showWizard && studentPrefill && !editing && (
        <p role="status" className="rounded-xl bg-primary/5 p-3 text-sm">
          {fill(t.fromStudentNote, { amount: FEES.FAMILY })}
        </p>
      )}
      {showWizard && (
        <Wizard
          key={editing?.id || editing?.type || `new-${regType}`}
          regType={regType}
          initial={editing?.id ? editing : editing?.type ? { type: editing.type } : studentPrefill}
          t={t}
          lang={lang}
          onDone={() => {
            setEditing(null);
            load();
          }}
        />
      )}
      <Link to="/portal" className="inline-block text-sm text-muted-foreground hover:text-primary">
        ← {t.back}
      </Link>
    </div>
  );
}
