import React, { useEffect, useState } from "react";
import { Loader2, Mail, Phone, ShieldCheck, User } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLang } from "@/lib/i18n";
import MobileOtpForm from "@/components/MobileOtpForm";
import { fill, regCopy, translateError } from "@/lib/registration-copy";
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
    newSubBoth: "Both your mobile number and email are needed for your account.",
    fullName: "Full name",
    otherEmail: "Email ID",
    otherPhone: "Mobile number",
    confirmEmailTitle: "Confirm your email",
    confirmEmailSub: "We sent a 6-digit code to {email}. Enter it to confirm your email, or do it later in Settings.",
    confirmEmail: "Confirm email",
    verifyMobileTitle: "Verify your mobile number",
    verifyMobileSub: "Send a code to +91 {mobile} and enter it, or do it later in Settings.",
    notNow: "Not now",
    emailConfirmed: "Email confirmed.",
    create: "Create account",
    creating: "Creating…",
    badPhone: "Enter a valid 10-digit mobile number.",
    badEmail: "Enter a valid email address.",
    nameRequired: "Enter your full name.",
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
    newSubBoth: "आपके खाते के लिए मोबाइल नंबर और ईमेल दोनों ज़रूरी हैं।",
    fullName: "पूरा नाम",
    otherEmail: "ईमेल आईडी",
    otherPhone: "मोबाइल नंबर",
    confirmEmailTitle: "अपना ईमेल पुष्टि करें",
    confirmEmailSub: "हमने {email} पर 6 अंकों का कोड भेजा है। ईमेल पुष्टि के लिए उसे दर्ज करें, या बाद में सेटिंग्स में करें।",
    confirmEmail: "ईमेल पुष्टि करें",
    verifyMobileTitle: "अपना मोबाइल नंबर सत्यापित करें",
    verifyMobileSub: "+91 {mobile} पर कोड भेजें और दर्ज करें, या बाद में सेटिंग्स में करें।",
    notNow: "अभी नहीं",
    emailConfirmed: "ईमेल की पुष्टि हो गई।",
    create: "खाता बनाएँ",
    creating: "बनाया जा रहा है…",
    badPhone: "मान्य 10 अंकों का मोबाइल नंबर दर्ज करें।",
    badEmail: "मान्य ईमेल पता दर्ज करें।",
    nameRequired: "अपना पूरा नाम दर्ज करें।",
  },
};
const RESEND_WAIT = 30;

// "Login or Sign up" on one screen, as on Flipkart: a phone number (or "Use Email-ID"), then the code. An existing
// account is logged in by the code. A new one gives its name and the other contact (both mobile and email are
// required, owner 2026-12-06); the one code is enough to sign up, and the other contact gets its own code right away
// ("Not now" leaves it for Settings, and the profile stays below 100% until it is done). onDone(result, isNew).
export default function CodeLogin({ onDone }) {
  const { lang } = useLang();
  const t = COPY[lang] || COPY.en;
  const rt = regCopy[lang];
  const [byEmail, setByEmail] = useState(false);
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [step, setStep] = useState("id"); // id → code → name (new only) → confirm-email / verify-mobile
  const [code, setCode] = useState("");
  const [fullName, setFullName] = useState("");
  const [other, setOther] = useState(""); // the email (phone sign-up) or mobile (email sign-up)
  const [created, setCreated] = useState(null); // the new account's session, while its other contact is verified
  const [verificationToken, setVerificationToken] = useState("");
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (wait <= 0) return undefined;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const digits = sanitizeMobile(mobile);
  const target = byEmail ? { email: email.trim().toLowerCase() } : { mobile: digits };
  const fail = (err) => setError(translateError(err.message, lang));

  const sendCode = async (e) => {
    e?.preventDefault();
    setError("");
    if (!byEmail && !/^[6-9]\d{9}$/.test(digits)) return setError(t.badPhone);
    if (byEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError(t.badEmail);
    setBusy(true);
    try {
      await base44.auth.requestLoginCode(target);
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
        setStep("name");
      } else onDone(result, false);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const otherDigits = sanitizeMobile(other);
  const otherEmail = other.trim().toLowerCase();
  const createAccount = async (e) => {
    e.preventDefault();
    setError("");
    if (!fullName.trim()) return setError(t.nameRequired);
    if (byEmail && !/^[6-9]\d{9}$/.test(otherDigits)) return setError(t.badPhone);
    if (!byEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(otherEmail)) return setError(t.badEmail);
    setBusy(true);
    try {
      const contacts = byEmail ? { email: target.email, mobile: otherDigits } : { mobile: digits, email: otherEmail };
      const result = await base44.auth.signUp({ ...contacts, verifiedWith: byEmail ? "EMAIL" : "MOBILE", verificationToken, fullName: fullName.trim() });
      setCreated(result);
      setCode("");
      if (byEmail) setStep("verify-mobile");
      else if (result?.emailCodeSent) setStep("confirm-email");
      else onDone(result, true);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const confirmEmail = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await base44.auth.confirmEmailChange({ code });
      onDone(created, true);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const resendEmailCode = async () => {
    setError("");
    try {
      await base44.auth.requestEmailChange({ email: otherEmail });
      setWait(RESEND_WAIT);
    } catch (err) {
      fail(err);
    }
  };

  const mobileVerified = async ({ mobile: verifiedMobile, verificationToken: token }) => {
    setError("");
    try {
      await base44.auth.updateMe({ phone: verifiedMobile, phoneVerificationToken: token });
      onDone(created, true);
    } catch (err) {
      fail(err);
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
        </div>
      )}

      {step === "id" && (
        <form onSubmit={sendCode} className="space-y-4" noValidate>
          {byEmail ? (
            <div className="space-y-2">
              <Label htmlFor="code-login-email">{t.email}</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input id="code-login-email" type="email" autoComplete="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} className="h-12 pl-10" />
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="code-login-phone">{t.phone}</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-muted-foreground">+91</span>
                <Input
                  id="code-login-phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  autoFocus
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
          <p className="text-xs text-muted-foreground">{t.terms}</p>
          <Button type="submit" className="h-12 w-full font-medium" disabled={busy}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            <span>{t.continue}</span>
          </Button>
        </form>
      )}

      {step === "code" && (
        <form onSubmit={checkCode} className="space-y-4">
          <p role="status" className="flex gap-2 rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-950 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-100">
            {byEmail ? <Mail className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> : <Phone className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}
            <span>{byEmail ? fill(t.codeSentEmail, { email: email.trim() }) : fill(t.codeSentPhone, { mobile: digits })}</span>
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
        <form onSubmit={createAccount} className="space-y-4" noValidate>
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground">{t.newTitle}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{fill(t.newSub, { who: byEmail ? email.trim().toLowerCase() : `+91 ${digits}` })}</p>
            <p className="mt-1 text-xs text-muted-foreground">{t.newSubBoth}</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="code-login-name">{t.fullName}</Label>
            <div className="relative">
              <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input id="code-login-name" autoComplete="name" autoFocus maxLength={255} value={fullName} onChange={(e) => setFullName(e.target.value)} className="h-12 pl-10" />
            </div>
          </div>
          {byEmail ? (
            <div className="space-y-2">
              <Label htmlFor="code-login-other-phone">{t.otherPhone}</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-muted-foreground">+91</span>
                <Input
                  id="code-login-other-phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  maxLength={16}
                  placeholder="98765 43210"
                  value={other}
                  onChange={(e) => setOther(sanitizeMobile(e.target.value))}
                  className="h-12 pl-12 text-base tracking-wide"
                  required
                />
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="code-login-other-email">{t.otherEmail}</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input id="code-login-other-email" type="email" autoComplete="email" maxLength={255} value={other} onChange={(e) => setOther(e.target.value)} className="h-12 pl-10" required />
              </div>
            </div>
          )}
          <Button type="submit" className="h-12 w-full font-medium" disabled={busy}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            <span>{busy ? t.creating : t.create}</span>
          </Button>
        </form>
      )}

      {step === "confirm-email" && (
        <form onSubmit={confirmEmail} className="space-y-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground">{t.confirmEmailTitle}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{fill(t.confirmEmailSub, { email: otherEmail })}</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="code-login-email-code">{rt.enterCode}</Label>
            <Input
              id="code-login-email-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              maxLength={6}
              placeholder="••••••"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              className="h-12 text-lg tracking-[0.5em]"
            />
          </div>
          <Button type="submit" className="h-12 w-full font-medium" disabled={busy || code.length !== 6}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            <span>{busy ? rt.verifying : t.confirmEmail}</span>
          </Button>
          <div className="flex flex-wrap justify-between gap-2 text-sm">
            <button type="button" className="text-primary hover:underline disabled:text-muted-foreground disabled:no-underline" disabled={wait > 0 || busy} onClick={resendEmailCode}>
              {wait > 0 ? fill(rt.resendIn, { s: wait }) : rt.resend}
            </button>
            <button type="button" className="text-muted-foreground hover:text-primary" onClick={() => onDone(created, true)}>
              {t.notNow}
            </button>
          </div>
        </form>
      )}

      {step === "verify-mobile" && (
        <div className="space-y-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground">{t.verifyMobileTitle}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{fill(t.verifyMobileSub, { mobile: otherDigits })}</p>
          </div>
          <MobileOtpForm initialMobile={otherDigits} autoFocus={false} onVerified={mobileVerified} />
          <button type="button" className="text-sm text-muted-foreground hover:text-primary" onClick={() => onDone(created, true)}>
            {t.notNow}
          </button>
        </div>
      )}
    </div>
  );
}
