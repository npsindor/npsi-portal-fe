import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Loader2, PartyPopper, Send } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import MemberAvatar from "@/components/MemberAvatar";
import { birthdayWishesApi, newRequestId, wishError } from "@/api/birthdayWishesApi";
import { useAuth } from "@/lib/AuthContext";
import FieldError, { focusFirstError } from "@/components/ui/field-error";

export const WISH_MESSAGE_MAX = 500;
const NAME_MAX = 80;

export const WISH_COPY = {
  en: {
    button: "Wish a Happy Birthday",
    anniversaryButton: "Wish a Happy Anniversary",
    anniversaryTitle: "Send Anniversary Wishes",
    anniversaryPh: "Happy Anniversary! Wishing you both a lifetime of love and happiness.",
    anniversarySentSub: (name) => `${name} will see it in their family's wishes.`,
    anniversaryPrivacy: "Your name and message are shown to the couple's family. Nothing else is shared.",
    anniversaryNeedMessage: "Please write your anniversary message.",
    title: "Send Birthday Wishes",
    to: (name) => `To ${name}`,
    yourName: "Your Name",
    namePh: "Your full name",
    sendingAs: (name) => `Sending as ${name}`,
    yourMessage: "Your Message",
    messagePh: "Happy Birthday! Wishing you a wonderful year ahead.",
    submit: "Submit Wish",
    sending: "Sending…",
    sent: "Your wish has been sent! 🎉",
    sentSub: (name) => `${name}'s family will see it in their Birthday Wishes.`,
    another: "Send another wish",
    close: "Close",
    needName: "Please enter your name.",
    needMessage: "Please write your birthday message.",
    chars: (n) => `${n}/${WISH_MESSAGE_MAX}`,
    privacy: "Your name and message are shown to the birthday family. Nothing else is shared.",
  },
  hi: {
    button: "जन्मदिन की शुभकामनाएँ दें",
    anniversaryButton: "वर्षगांठ की शुभकामनाएँ दें",
    anniversaryTitle: "वर्षगांठ शुभकामना संदेश भेजें",
    anniversaryPh: "विवाह वर्षगांठ की हार्दिक शुभकामनाएँ! आप दोनों का साथ सदा खुशियों से भरा रहे।",
    anniversarySentSub: (name) => `${name} इसे परिवार की शुभकामनाओं में देखेंगे।`,
    anniversaryPrivacy: "आपका नाम और संदेश दंपति के परिवार को दिखेगा। और कुछ साझा नहीं होता।",
    anniversaryNeedMessage: "कृपया अपना शुभकामना संदेश लिखें।",
    title: "शुभकामना संदेश भेजें",
    to: (name) => `${name} के लिए`,
    yourName: "आपका नाम",
    namePh: "आपका पूरा नाम",
    sendingAs: (name) => `${name} के नाम से भेजा जा रहा है`,
    yourMessage: "आपका संदेश",
    messagePh: "जन्मदिन की हार्दिक शुभकामनाएँ! आपका जीवन खुशियों से भरा रहे।",
    submit: "संदेश भेजें",
    sending: "भेजा जा रहा है…",
    sent: "आपकी शुभकामना भेज दी गई! 🎉",
    sentSub: (name) => `${name} का परिवार इसे "जन्मदिन की शुभकामनाएँ" में देखेगा।`,
    another: "एक और शुभकामना भेजें",
    close: "बंद करें",
    needName: "कृपया अपना नाम लिखें।",
    needMessage: "कृपया अपना शुभकामना संदेश लिखें।",
    chars: (n) => `${n}/${WISH_MESSAGE_MAX}`,
    privacy: "आपका नाम और संदेश जन्मदिन वाले परिवार को दिखेगा। और कुछ साझा नहीं होता।",
  },
};

// The "Send Birthday Wishes" popup for one birthday person (by member id). A logged-in member sends under their
// account name; a public visitor types a name. One request id per press of Submit, so a double click or a retry
// saves one wish.
// occasion="ANNIVERSARY": the same popup for a couple on "Today Anniversary".
export default function WishDialog({ person, occasion = "BIRTHDAY", lang = "en", open, onOpenChange }) {
  const base = WISH_COPY[lang] || WISH_COPY.en;
  const t =
    occasion === "ANNIVERSARY"
      ? { ...base, title: base.anniversaryTitle, messagePh: base.anniversaryPh, sentSub: base.anniversarySentSub, privacy: base.anniversaryPrivacy, needMessage: base.anniversaryNeedMessage }
      : base;
  const { user } = useAuth();
  const loggedIn = Boolean(user?.id);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [sent, setSent] = useState(null);
  const requestId = useRef(newRequestId());

  useEffect(() => {
    if (!open) return;
    setError("");
    setFieldErrors({});
    setSent(null);
    setMessage("");
    requestId.current = newRequestId();
  }, [open, person?.id]);

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setError("");
    const found = {};
    if (!loggedIn && name.trim().length < 2) found.name = t.needName;
    if (message.trim().length < 2) found.message = t.needMessage;
    setFieldErrors(found);
    if (Object.keys(found).length) return focusFirstError(["wish-name", "wish-message"].filter((id) => found[id.slice(5)]));
    setBusy(true);
    try {
      const wish = await birthdayWishesApi.send({
        recipientMemberId: person.id,
        occasion,
        senderName: name.trim(),
        message: message.trim(),
        clientRequestId: requestId.current,
        loggedIn,
      });
      setSent(wish);
    } catch (cause) {
      setError(wishError(cause, lang));
      // A refused wish (not a network failure) may be fixed and sent again as a new request.
      if (cause?.status && cause.status < 500) requestId.current = newRequestId();
    } finally {
      setBusy(false);
    }
  };
  const again = () => {
    setSent(null);
    setMessage("");
    requestId.current = newRequestId();
  };
  if (!person) return null;
  const field = "mt-1.5 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-base outline-none focus:border-maroon focus:ring-1 focus:ring-maroon";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display text-xl text-maroon">
            <PartyPopper className="h-5 w-5 text-gold-dark" aria-hidden="true" /> {t.title}
          </DialogTitle>
          <DialogDescription asChild>
            <div className="mt-2 flex items-center gap-3 rounded-xl border border-gold/30 bg-gold/10 p-3 text-left">
              <MemberAvatar name={person.name} photoUrl={person.photoUrl} size={44} />
              <div className="min-w-0">
                <div className="truncate font-semibold text-foreground">{t.to(person.name)}</div>
                {person.place && <div className="truncate text-xs text-muted-foreground">{person.place}</div>}
              </div>
            </div>
          </DialogDescription>
        </DialogHeader>

        {sent ? (
          <div role="status" className="py-4 text-center">
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" aria-hidden="true" />
            <p className="mt-3 font-display text-lg font-semibold text-maroon">{t.sent}</p>
            <p className="mt-1 text-sm text-muted-foreground">{t.sentSub(person.name)}</p>
            <blockquote className="mx-auto mt-4 max-w-sm whitespace-pre-line rounded-xl border border-border bg-muted/40 p-3 text-left text-sm text-foreground">
              {sent.message}
              <footer className="mt-1 text-xs text-muted-foreground">— {sent.senderName}</footer>
            </blockquote>
            <div className="mt-5 flex justify-center gap-2">
              <button type="button" onClick={again} className="rounded-full border border-gold/50 px-4 py-2 text-sm font-semibold text-maroon hover:bg-gold/10">{t.another}</button>
              <button type="button" onClick={() => onOpenChange(false)} className="rounded-full bg-maroon px-4 py-2 text-sm font-semibold text-cream hover:bg-maroon-dark">{t.close}</button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="space-y-4">
            {loggedIn ? (
              <p className="rounded-lg bg-muted/50 px-3 py-2 text-sm text-muted-foreground">{t.sendingAs(user.fullName || user.email || "")}</p>
            ) : (
              <div className={fieldErrors.name ? "field-invalid" : undefined}>
                <label htmlFor="wish-name" className="text-sm font-semibold text-foreground">{t.yourName} *</label>
                <input id="wish-name" className={field} maxLength={NAME_MAX} autoComplete="name" placeholder={t.namePh} aria-invalid={Boolean(fieldErrors.name)} value={name} onChange={(e) => { setName(e.target.value); setFieldErrors((c) => ({ ...c, name: undefined })); }} />
                <FieldError id="wish-name-error" message={fieldErrors.name} />
              </div>
            )}
            <div className={fieldErrors.message ? "field-invalid" : undefined}>
              <label htmlFor="wish-message" className="text-sm font-semibold text-foreground">{t.yourMessage} *</label>
              <textarea id="wish-message" className={`${field} resize-none`} rows={4} maxLength={WISH_MESSAGE_MAX} placeholder={t.messagePh} aria-invalid={Boolean(fieldErrors.message)} value={message} onChange={(e) => { setMessage(e.target.value); setFieldErrors((c) => ({ ...c, message: undefined })); }} />
              <FieldError id="wish-message-error" message={fieldErrors.message} />
              <div className="mt-1 flex justify-between gap-2 text-xs text-muted-foreground">
                <span>{t.privacy}</span>
                <span aria-hidden="true">{t.chars(message.length)}</span>
              </div>
            </div>
            {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error}</p>}
            <button type="submit" disabled={busy} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-maroon px-5 py-3 text-sm font-semibold text-cream shadow-sm transition hover:bg-maroon-dark disabled:opacity-60">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
              {busy ? t.sending : t.submit}
            </button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
