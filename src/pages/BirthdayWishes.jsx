import { useCallback, useEffect, useMemo, useState } from "react";
import { Cake, Globe, RefreshCw, UserRound, Users } from "lucide-react";
import { birthdayWishesApi } from "@/api/birthdayWishesApi";
import { useLang } from "@/lib/i18n";

// Member portal → Birthday Wishes: every wish the members of this family received from the home page birthday cards,
// newest first. A list of the family's members (with how many wishes each got) on the left; their wish cards on the
// right. Names and messages only: who sent a public wish is shown by the name they typed, never an address.
const COPY = {
  en: {
    title: "Birthday Wishes",
    sub: "Wishes your family members received on their birthday from the home page.",
    all: "All members",
    total: (n) => `${n} wishes received`,
    from: "From",
    member: "Member",
    visitor: "Public Visitor",
    empty: "No birthday wishes yet.",
    emptySub: "When someone sends a wish from the home page on a family member's birthday, it appears here.",
    refresh: "Refresh",
    error: "Could not load the wishes. Please try again.",
    members: "Family members",
  },
  hi: {
    title: "जन्मदिन की शुभकामनाएँ",
    sub: "होम पेज से जन्मदिन पर आपके परिवार के सदस्यों को मिली शुभकामनाएँ।",
    all: "सभी सदस्य",
    total: (n) => `${n} शुभकामनाएँ मिलीं`,
    from: "भेजने वाले",
    member: "सदस्य",
    visitor: "सार्वजनिक आगंतुक",
    empty: "अभी तक कोई शुभकामना संदेश नहीं मिला है।",
    emptySub: "परिवार के किसी सदस्य के जन्मदिन पर कोई होम पेज से शुभकामना भेजेगा, तो वह यहाँ दिखेगी।",
    refresh: "रीफ़्रेश",
    error: "शुभकामनाएँ लोड नहीं हो सकीं। कृपया फिर कोशिश करें।",
    members: "परिवार के सदस्य",
  },
};
const REFRESH_MS = 60_000;

export default function BirthdayWishes() {
  const { lang } = useLang();
  const t = COPY[lang] || COPY.en;
  const locale = lang === "hi" ? "hi-IN" : "en-IN";
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [member, setMember] = useState("");
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await birthdayWishesApi.mine());
      setError("");
    } catch {
      setError(t.error);
      setData((current) => current ?? { total: 0, members: [], wishes: [] });
    } finally {
      setLoading(false);
    }
  }, [t.error]);
  // New wishes show up on their own: every minute while the page is open, and when the tab comes back into view.
  useEffect(() => {
    load();
    const timer = setInterval(() => { if (!document.hidden) load(); }, REFRESH_MS);
    const onVisible = () => { if (!document.hidden) load(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, [load]);

  const wishes = useMemo(() => (data?.wishes || []).filter((wish) => !member || wish.recipientMemberId === member), [data, member]);
  const when = (value) => new Date(value).toLocaleString(locale, { day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });

  if (!data) return <div className="flex h-64 items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-4 border-gold/30 border-t-maroon" /></div>;

  const memberButton = (id, label, count) => (
    <button
      key={id || "all"}
      type="button"
      onClick={() => setMember(id)}
      aria-pressed={member === id}
      className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-sm transition ${member === id ? "bg-maroon text-cream" : "text-foreground hover:bg-muted"}`}
    >
      <span className="truncate">{label}</span>
      <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${member === id ? "bg-gold text-maroon" : "bg-gold/15 text-gold-dark"}`}>{count}</span>
    </button>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 font-display text-3xl font-semibold text-maroon"><Cake className="h-7 w-7 text-gold-dark" aria-hidden="true" /> {t.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t.sub}</p>
        </div>
        <div className="flex items-center gap-2">
          <span role="status" className="rounded-full bg-gold/15 px-3 py-1.5 text-sm font-semibold text-gold-dark">{t.total(data.total)}</span>
          <button type="button" onClick={load} disabled={loading} className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 px-3 py-1.5 text-xs font-semibold text-maroon hover:bg-gold/10 disabled:opacity-60">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" /> {t.refresh}
          </button>
        </div>
      </div>
      {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}

      {data.total === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border p-14 text-center">
          <div className="text-4xl" aria-hidden="true">🎂</div>
          <div className="mt-3 text-sm font-semibold text-foreground">{t.empty}</div>
          <p className="mt-1 max-w-sm text-xs text-muted-foreground">{t.emptySub}</p>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-[15rem_minmax(0,1fr)]">
          <nav aria-label={t.members} className="h-fit space-y-1 rounded-2xl border border-gold/30 bg-card p-2 md:sticky md:top-4">
            {memberButton("", t.all, data.total)}
            {data.members.map((m) => memberButton(m.memberId, m.name, m.total))}
          </nav>
          <ul className="space-y-3" aria-label={t.title}>
            {wishes.map((wish) => (
              <li key={wish.id} className="premium-card relative overflow-hidden p-4 sm:p-5" data-testid={`wish-${wish.id}`}>
                <span className="pointer-events-none absolute -right-2 -top-2 text-3xl opacity-20" aria-hidden="true">🎉</span>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-muted-foreground">{t.from}:</span>
                  <span className="font-semibold text-foreground">{wish.senderName}</span>
                  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${wish.senderType === "MEMBER" ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200" : "bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-200"}`}>
                    {wish.senderType === "MEMBER" ? <UserRound className="h-3 w-3" aria-hidden="true" /> : <Globe className="h-3 w-3" aria-hidden="true" />}
                    {wish.senderType === "MEMBER" ? t.member : t.visitor}
                  </span>
                </div>
                <p className="mt-2 whitespace-pre-line break-words text-base leading-relaxed text-foreground">{wish.message}</p>
                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1"><Users className="h-3 w-3" aria-hidden="true" /> {wish.recipientName}</span>
                  {wish.occasion === "ANNIVERSARY" && <span className="font-semibold text-maroon">💐 {lang === "hi" ? "विवाह वर्षगांठ" : "Anniversary"}</span>}
                  <time dateTime={wish.createdAt}>{when(wish.createdAt)}</time>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
