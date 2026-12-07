import React, { useEffect, useState } from "react";
import { Loader2, Mail, Phone, ShieldCheck, User } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLang } from "@/lib/i18n";
import { fill, regCopy, translateError } from "@/lib/registration-copy";
import { REGISTER_EMAIL_KEY } from "@/lib/student-flow";
import { sanitizeMobile } from "@/lib/utils";

const COPY = {
  en: {
    phone: "Phone number",
    email: "Email ID",
    useEmail: "Use Email-ID",
    usePhone: "Use phone number",
    continue: "Continue",
    terms: "By continuing, you agree to the Sangathan's rules and privacy terms.",
    codeSentPhone: "Enter the code sent to +91 {mobile}.",
    codeSentEmail: "Enter the code sent to {email}.",
    change: "Change",
    newTitle: "Welcome! Create your account",
    newSub: "{who} is verified. Tell us your name to finish.",
    newSubEmail: "You can verify your mobile number after logging in; it's needed before you submit a registration.",
    fullName: "Full name",
    create: "Create account",
    creating: "Creating…",
    badPhone: "Enter a valid 10-digit mobile number.",
    badEmail: "Enter a valid email address.",
    nameRequired: "Enter your full name.",
    regHint: "Both are needed to register. A code is sent to your mobile number and another to your email; enter either one.",
    loginInstead: "Log in with this {what}",
    codeSentBoth: "We sent a code to +91 {mobile} and another to {email}. Enter either one.",
  },
  hi: {
    phone: "मोबाइल नंबर",
    email: "ईमेल आईडी",
    useEmail: "ईमेल से जारी रखें",
    usePhone: "मोबाइल नंबर से जारी रखें",
    continue: "जारी रखें",
    terms: "जारी रखकर आप संगठन के नियमों और गोपनीयता शर्तों से सहमत होते हैं।",
    codeSentPhone: "+91 {mobile} पर भेजा गया कोड दर्ज करें।",
    codeSentEmail: "{email} पर भेजा गया कोड दर्ज करें।",
    change: "बदलें",
    newTitle: "स्वागत है! अपना खाता बनाएँ",
    newSub: "{who} सत्यापित हो गया। पूरा करने के लिए अपना नाम बताएँ।",
    newSubEmail: "लॉगिन के बाद आप अपना मोबाइल नंबर सत्यापित कर सकते हैं; पंजीकरण जमा करने से पहले यह ज़रूरी है।",
    fullName: "पूरा नाम",
    create: "खाता बनाएँ",
    creating: "बनाया जा रहा है…",
    badPhone: "मान्य 10 अंकों का मोबाइल नंबर दर्ज करें।",
    badEmail: "मान्य ईमेल पता दर्ज करें।",
    nameRequired: "अपना पूरा नाम दर्ज करें।",
    regHint: "पंजीकरण के लिए दोनों ज़रूरी हैं। एक कोड आपके मोबाइल नंबर पर और एक आपके ईमेल पर भेजा जाएगा; कोई भी एक दर्ज करें।",
    loginInstead: "इसी {what} से लॉगिन करें",
    codeSentBoth: "+91 {mobile} और {email} दोनों पर कोड भेजा गया है। कोई भी एक कोड दर्ज करें।",
  },
};
const RESEND_WAIT = 30;
// The server's answer when the mobile / email on the Register screen already has an account (owner, 2026-12-07).
const TAKEN = {
  "This mobile number is already registered. Log in with it to continue.": "MOBILE",
  "This email address is already registered. Log in with it to continue.": "EMAIL",
};
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// "Login or Sign up" on one screen, as on Flipkart: a phone number (or "Use Email-ID"), then the code. An existing
// account is logged in by the code; a new number gives its name and the account is created. onDone(result, isNew).
// register: coming from Join the Sangathan (Register as a Family / Student), the mobile number and the email are asked
// together, both required; the code goes to the mobile.
export default function CodeLogin({ onDone, register: registerMode = false }) {
  const { lang } = useLang();
  const t = COPY[lang] || COPY.en;
  const rt = regCopy[lang];
  // An already-registered mobile / email on the Register screen: "Log in with this …" turns it into the plain login.
  const [taken, setTaken] = useState(null); // "MOBILE" | "EMAIL"
  const [loginInstead, setLoginInstead] = useState(false);
  const register = registerMode && !loginInstead;
  const [byEmailChoice, setByEmail] = useState(false);
  const byEmail = !register && byEmailChoice;
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [step, setStep] = useState("id"); // id → code → name (new number only)
  const [code, setCode] = useState("");
  const [fullName, setFullName] = useState("");
  const [verificationToken, setVerificationToken] = useState("");
  // register: where the codes went (sentTo from the server) and whose code was entered (verifiedWith).
  const [sentTo, setSentTo] = useState([]);
  const [verifiedWith, setVerifiedWith] = useState("MOBILE");
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (wait <= 0) return undefined;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const digits = sanitizeMobile(mobile);
  const cleanEmail = email.trim().toLowerCase();
  // register: both go to the server, which sends a code to each and accepts either.
  const target = register ? { mobile: digits, email: cleanEmail } : byEmail ? { email: cleanEmail } : { mobile: digits };
  const fail = (err) => {
    setTaken(register ? TAKEN[err.message] || null : null);
    setError(translateError(err.message, lang));
  };
  const logInWithTaken = () => {
    setByEmail(taken === "EMAIL");
    setLoginInstead(true);
    setTaken(null);
    setError("");
  };

  const sendCode = async (e) => {
    e?.preventDefault();
    setError("");
    setTaken(null);
    if (!byEmail && !/^[6-9]\d{9}$/.test(digits)) return setError(t.badPhone);
    if (byEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError(t.badEmail);
    if (register && !EMAIL_RE.test(email.trim())) return setError(t.badEmail);
    setBusy(true);
    try {
      const sent = await base44.auth.requestLoginCode(target);
      setSentTo(Array.isArray(sent?.sentTo) ? sent.sentTo : []);
      if (register) {
        try {
          sessionStorage.setItem(REGISTER_EMAIL_KEY, cleanEmail);
        } catch {
          /* storage off: the email is typed again on the form */
        }
      }
      setCode("");
      setStep("code");
      setWait(RESEND_WAIT);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const checkCode = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const result = await base44.auth.verifyLoginCode({ ...target, code });
      if (result?.status === "NEW_ACCOUNT") {
        setVerificationToken(result.verificationToken);
        setVerifiedWith(result.verifiedWith === "EMAIL" ? "EMAIL" : "MOBILE");
        setStep("name");
      } else onDone(result, false);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const createAccount = async (e) => {
    e.preventDefault();
    setError("");
    if (!fullName.trim()) return setError(t.nameRequired);
    setBusy(true);
    try {
      // register: the email's code proved the email (the mobile is kept, verified later on the form); the mobile's code
      // proved the mobile (the email waits on the registration form, where it gets its confirmation code).
      const contacts = !register ? target : verifiedWith === "EMAIL" ? { email: cleanEmail, mobile: digits, verifiedWith } : { mobile: digits, verifiedWith };
      onDone(await base44.auth.signUp({ ...contacts, verificationToken, fullName: fullName.trim() }), true);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const restart = () => {
    setStep("id");
    setCode("");
    setError("");
    setWait(0);
  };

  return (
    <div className="space-y-4">
      {error && (
        <div role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          {error}
          {taken && (
            <button type="button" onClick={logInWithTaken} className="mt-2 block font-semibold underline underline-offset-2">
              {fill(t.loginInstead, { what: taken === "EMAIL" ? t.email : t.phone })}
            </button>
          )}
        </div>
      )}

      {step === "id" && (
        <form onSubmit={sendCode} className="flex flex-col gap-4" noValidate>
          {(register || byEmail) && (
            <div className={`space-y-2 ${register ? "order-2" : ""}`}>
              <Label htmlFor="code-login-email">{register ? `${t.email} *` : t.email}</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input id="code-login-email" type="email" autoComplete="email" autoFocus={!register} required={register} value={email} onChange={(e) => setEmail(e.target.value)} className="h-12 pl-10" />
              </div>
            </div>
          )}
          {(register || !byEmail) && (
            <div className={`space-y-2 ${register ? "order-1" : ""}`}>
              <Label htmlFor="code-login-phone">{register ? `${t.phone} *` : t.phone}</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-muted-foreground">+91</span>
                <Input
                  id="code-login-phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  autoFocus
                  required={register}
                  maxLength={16}
                  placeholder="98765 43210"
                  value={mobile}
                  // "+91 98765 43210", "098765 43210" or a pasted number all become the 10 digits.
                  onChange={(e) => setMobile(sanitizeMobile(e.target.value))}
                  className="h-12 pl-12 text-base tracking-wide"
                />
              </div>
            </div>
          )}
          {register ? (
            <p className="order-3 text-xs text-muted-foreground" data-testid="register-contacts-hint">{t.regHint}</p>
          ) : (
          <div className="flex justify-end">
            <button
              type="button"
              className="text-sm font-medium text-primary hover:underline"
              onClick={() => {
                setByEmail((value) => !value);
                setError("");
              }}
            >
              {byEmail ? t.usePhone : t.useEmail}
            </button>
          </div>
          )}
          <p className="order-4 text-xs text-muted-foreground">{t.terms}</p>
          <Button type="submit" className="order-5 h-12 w-full font-medium" disabled={busy}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            <span>{t.continue}</span>
          </Button>
        </form>
      )}

      {step === "code" && (
        <form onSubmit={checkCode} className="space-y-4">
          <p role="status" className="flex gap-2 rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-950 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-100">
            {byEmail || (register && !sentTo.includes("MOBILE")) ? <Mail className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> : <Phone className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}
            <span>
              {register && sentTo.includes("MOBILE") && sentTo.includes("EMAIL")
                ? fill(t.codeSentBoth, { mobile: digits, email: cleanEmail })
                : byEmail || (register && sentTo.length === 1 && sentTo[0] === "EMAIL")
                  ? fill(t.codeSentEmail, { email: cleanEmail })
                  : fill(t.codeSentPhone, { mobile: digits })}
            </span>
          </p>
          <div className="space-y-2">
            <Label htmlFor="code-login-code">{rt.enterCode}</Label>
            <div className="relative">
              <ShieldCheck className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                id="code-login-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                maxLength={6}
                placeholder="••••••"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                className="h-12 pl-10 text-lg tracking-[0.5em]"
                required
              />
            </div>
          </div>
          <Button type="submit" className="h-12 w-full font-medium" disabled={busy || code.length !== 6}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            <span>{busy ? rt.verifying : rt.verify}</span>
          </Button>
          <div className="flex flex-wrap justify-between gap-2 text-sm">
            <button type="button" className="text-primary hover:underline disabled:text-muted-foreground disabled:no-underline" disabled={wait > 0 || busy} onClick={sendCode}>
              {wait > 0 ? fill(rt.resendIn, { s: wait }) : rt.resend}
            </button>
            <button type="button" className="text-muted-foreground hover:text-primary" onClick={restart}>
              {t.change}
            </button>
          </div>
        </form>
      )}

      {step === "name" && (
        <form onSubmit={createAccount} className="space-y-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground">{t.newTitle}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{fill(t.newSub, { who: byEmail || (register && verifiedWith === "EMAIL") ? cleanEmail : `+91 ${digits}` })}</p>
            {byEmail && <p className="mt-1 text-xs text-muted-foreground">{t.newSubEmail}</p>}
            {register && (
              <p className="mt-1 text-xs text-muted-foreground">
                {verifiedWith === "EMAIL" ? `${t.phone}: +91 ${digits}` : `${t.email}: ${cleanEmail}`}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="code-login-name">{t.fullName}</Label>
            <div className="relative">
              <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input id="code-login-name" autoComplete="name" autoFocus maxLength={255} value={fullName} onChange={(e) => setFullName(e.target.value)} className="h-12 pl-10" />
            </div>
          </div>
          <Button type="submit" className="h-12 w-full font-medium" disabled={busy}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            <span>{busy ? t.creating : t.create}</span>
          </Button>
        </form>
      )}
    </div>
  );
}
