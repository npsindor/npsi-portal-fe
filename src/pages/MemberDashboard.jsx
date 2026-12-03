import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, Bell, Users, ArrowRight, UserPlus, Cake } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import MembershipPass from "@/components/MembershipPass";
import ProfileCompletionCard from "@/components/ProfileCompletionCard";
import FamilyInvitations from "@/components/FamilyInvitations";
import VerifyMobileCard from "@/components/VerifyMobileCard";
import MyEventMemberships from "@/components/event-members/MyEventMemberships";
import RequestTransferModal from "@/components/RequestTransferModal";
import { ArrowRightLeft } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { birthdayWishesApi } from "@/api/birthdayWishesApi";
import { useAuth } from "@/lib/AuthContext";
import { useLang } from "@/lib/i18n";
import { resolveMyFamily } from "@/lib/resolveMyFamily";
import { localizedText } from "@/lib/utils";
import { calendarDate } from "@/lib/dates";

const L = {
  en: {
    greeting: "Namaste",
    welcome: "Welcome to your Patidar Samaj family dashboard.",
    familyMembers: "Family Members",
    viewAll: "View all",
    membersUnit: "members",
    addMember: "Add Member",
    recentNotif: "Recent Notifications",
    all: "All",
    noNotif: "No notifications.",
    noFamily: "No active family membership found linked to your account.",
    registerFamily: "Register Your Family",
    sagunWorkspace: "Shagun Bandhan profiles and requests",
    upcomingEvents: "Upcoming Events",
    noEvents: "No upcoming events.",
    viewEvent: "View Event",
    digitalCard: "Digital Membership Card",
    head: "Head",
    close: "Close",
    member: "Member",
    studentBadge: "Student ID",
    studentTransferHint: "You're registered as a student. Become a family member by registering yourself (₹500), or ask to join an existing family.",
    becomeMember: "Become a family member · ₹500",
    requestTransfer: "Request Family Transfer",
    birthdayWishes: "Birthday Wishes",
    wishesCount: (n) => (n === 1 ? "1 wish received" : `${n} wishes received`),
    noWishes: "No birthday wishes yet.",
  },
  hi: {
    greeting: "नमस्ते",
    welcome: "पाटीदार समाज परिवार डैशबोर्ड में आपका स्वागत है।",
    familyMembers: "परिवार के सदस्य",
    viewAll: "सभी देखें",
    membersUnit: "सदस्य",
    addMember: "सदस्य जोड़ें",
    recentNotif: "हाल की सूचनाएँ",
    all: "सभी",
    noNotif: "कोई सूचना नहीं।",
    noFamily: "आपके खाते से कोई सक्रिय परिवार सदस्यता जुड़ी नहीं है।",
    registerFamily: "अपना परिवार रजिस्टर करें",
    sagunWorkspace: "शगुन बंधन परिचय और अनुरोध",
    upcomingEvents: "आगामी कार्यक्रम",
    noEvents: "कोई आगामी कार्यक्रम नहीं।",
    viewEvent: "कार्यक्रम देखें",
    digitalCard: "डिजिटल सदस्यता कार्ड",
    head: "मुखिया",
    close: "बंद करें",
    member: "सदस्य",
    studentBadge: "स्टूडेंट आईडी",
    studentTransferHint: "आप स्टूडेंट के रूप में पंजीकृत हैं। स्वयं पंजीकरण (₹500) करके परिवार सदस्य बनें, या किसी मौजूदा परिवार से जुड़ने का अनुरोध करें।",
    becomeMember: "परिवार सदस्य बनें · ₹500",
    requestTransfer: "परिवार ट्रांसफर अनुरोध",
    birthdayWishes: "जन्मदिन की शुभकामनाएँ",
    wishesCount: (n) => `${n} शुभकामनाएँ मिलीं`,
    noWishes: "अभी तक कोई शुभकामना संदेश नहीं मिला है।",
  },
};

export default function MemberDashboard() {
  const { user, checkUserAuth } = useAuth();
  const { lang } = useLang();
  const t = L[lang];
  const [family, setFamily] = useState(null);
  const [members, setMembers] = useState([]);
  const [student, setStudent] = useState(null);
  const [events, setEvents] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCard, setShowCard] = useState(false);
  const [showQrZoom, setShowQrZoom] = useState(false);
  const [showTransfer, setShowTransfer] = useState(false);
  // Only the head's login adds members.
  const [canManage, setCanManage] = useState(true);
  const [wishCount, setWishCount] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const { family: mine, members: mems, student: stu, canManageMembers } = await resolveMyFamily(user);
        setCanManage(canManageMembers !== false);
        setFamily(mine);
        setMembers(mems);
        setStudent(stu);
        if (mine) birthdayWishesApi.mine().then((data) => setWishCount(data?.total ?? 0), () => setWishCount(null));
        const evs = await base44.entities.Event.list("-date", 5);
        setEvents(evs.filter((e) => e.status === "PUBLISHED"));
        const notifs = await base44.entities.Notification.list("-date", 5);
        setNotifications(notifs);
      } catch {
      } finally {
        setLoading(false);
      }
    })();
  }, [user]);

  if (loading) {
    return <div className="flex h-64 items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-4 border-gold/30 border-t-maroon" /></div>;
  }

  return (
    <div className="space-y-6">
      {/* Greeting */}
      <div>
        <h1 className="font-display text-3xl font-semibold text-maroon">
          {t.greeting}, {user?.fullName?.split(" ")[0] || t.member} 🙏
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{t.welcome}</p>
      </div>

      {user?.role !== "admin" && <FamilyInvitations onJoined={() => window.location.reload()} />}
      {user?.role !== "admin" && <VerifyMobileCard user={user} onVerified={checkUserAuth} dismissible />}
      {user?.role !== "admin" && <ProfileCompletionCard nudge />}
      {user?.role !== "admin" && <MyEventMemberships />}
      {user?.role !== "admin" && <Link to="/sagun/workspace" className="inline-flex items-center gap-2 rounded-xl border border-gold/30 bg-card px-4 py-3 text-sm font-semibold text-maroon hover:border-maroon">{t.sagunWorkspace}<ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>}

      {family ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <MembershipPass family={family} onFlip={() => setShowCard(true)} />
          <div className="space-y-4">
            {/* Birthday Wishes: what the family's members received from the home page birthday cards. */}
            <Link to="/portal/birthday-wishes" className="flex items-center justify-between gap-3 rounded-2xl border border-gold/40 bg-gradient-to-r from-gold/15 to-card p-4 transition hover:border-maroon">
              <span className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gold/25 text-xl" aria-hidden="true">🎂</span>
                <span>
                  <span className="flex items-center gap-1.5 font-display text-sm font-semibold uppercase tracking-wide text-maroon"><Cake className="h-4 w-4" aria-hidden="true" /> {t.birthdayWishes}</span>
                  <span className="block text-xs text-muted-foreground">{wishCount ? t.wishesCount(wishCount) : t.noWishes}</span>
                </span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-maroon" aria-hidden="true" />
            </Link>
            <div className="rounded-2xl border border-gold/30 bg-card p-5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold uppercase tracking-wide text-maroon">{t.familyMembers}</h3>
                <Link to="/portal/family" className="text-xs font-semibold text-maroon hover:underline">{t.viewAll} →</Link>
              </div>
              <div className="mt-3 flex items-center gap-2 text-2xl font-bold text-maroon">
                <Users className="h-5 w-5" /> {family.memberCount || members.length}
                <span className="text-sm font-normal text-muted-foreground">{t.membersUnit}</span>
              </div>
              {canManage && (
                <Link to="/portal/family" className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-maroon px-4 py-2 text-xs font-semibold text-cream hover:bg-maroon-dark">
                  <UserPlus className="h-3.5 w-3.5" /> {t.addMember}
                </Link>
              )}
            </div>
            <div className="rounded-2xl border border-gold/30 bg-card p-5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold uppercase tracking-wide text-maroon">{t.recentNotif}</h3>
                <Link to="/portal/notifications" className="text-xs font-semibold text-maroon hover:underline">{t.all} →</Link>
              </div>
              <div className="mt-3 space-y-2">
                {notifications.slice(0, 3).map((n) => (
                  <div key={n.id} className="flex items-start gap-2 rounded-xl border border-border p-2.5">
                    <Bell className="mt-0.5 h-3.5 w-3.5 text-maroon" />
                    <div>
                      <div className="text-xs font-semibold text-foreground">{n.title}</div>
                      <div className="text-xs text-muted-foreground line-clamp-1">{n.message}</div>
                    </div>
                  </div>
                ))}
                {notifications.length === 0 && <p className="text-xs text-muted-foreground">{t.noNotif}</p>}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-border p-10 text-center">
          <p className="text-sm text-muted-foreground">{t.noFamily}</p>
          {student ? (
            <>
              <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-xs font-semibold text-maroon">
                <ArrowRightLeft className="h-3.5 w-3.5" /> {t.studentBadge}: {student.studentId}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">{t.studentTransferHint}</p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                <Link to="/portal/registration?type=family&from=student" className="inline-flex items-center gap-1.5 rounded-full bg-maroon px-5 py-2.5 text-sm font-semibold text-cream hover:bg-maroon-dark">
                  <UserPlus className="h-4 w-4" aria-hidden="true" /> {t.becomeMember}
                </Link>
                <button type="button" onClick={() => setShowTransfer(true)} className="inline-flex items-center gap-1.5 rounded-full border border-maroon/30 px-5 py-2.5 text-sm font-semibold text-maroon hover:bg-muted">
                  <ArrowRightLeft className="h-4 w-4" /> {t.requestTransfer}
                </button>
              </div>
            </>
          ) : (
            <Link to="/portal/registration" className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-maroon px-5 py-2.5 text-sm font-semibold text-cream hover:bg-maroon-dark">
              {t.registerFamily} <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </div>
      )}

      {/* Upcoming events */}
      <div>
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold text-maroon">{t.upcomingEvents}</h2>
          <Link to="/portal/events" className="text-xs font-semibold text-maroon hover:underline">{t.viewAll} →</Link>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {events.length === 0 && <p className="text-sm text-muted-foreground">{t.noEvents}</p>}
          {events.map((ev) => (
            <div key={ev.id} className="overflow-hidden rounded-2xl border border-gold/30 bg-card shadow-sm">
              <div className="h-28 bg-gradient-to-br from-maroon to-maroon-dark">
                {ev.bannerUrl && <img src={ev.bannerUrl} alt={localizedText(ev, "title", lang)} loading="lazy" decoding="async" className="h-full w-full object-cover" />}
              </div>
              <div className="p-3.5">
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <CalendarDays className="h-3.5 w-3.5" />
                  {ev.date ? calendarDate(ev.date).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short" }) : "—"}
                </div>
                <h3 className="mt-1 font-display text-sm font-semibold text-maroon">{localizedText(ev, "title", lang)}</h3>
                <p className="mt-1 text-xs text-muted-foreground line-clamp-1">{ev.venue}</p>
                <Link to="/portal/events" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-maroon hover:underline">
                  {t.viewEvent} <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Digital card modal */}
      {showCard && family && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setShowCard(false)}>
          <div className="w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
            <div className="maroon-pass relative overflow-hidden rounded-2xl border-2 border-gold/60 p-6 text-cream shadow-2xl">
              <div className="text-center">
                <div className="text-[0.6rem] uppercase tracking-[0.2em] text-gold/80">{t.digitalCard}</div>
                <button
                  type="button"
                  onClick={() => setShowQrZoom(true)}
                  className="mx-auto mt-4 flex h-56 w-56 items-center justify-center rounded-xl border-2 border-gold/50 bg-cream p-2 transition hover:scale-105 active:scale-95"
                  title="Tap to enlarge"
                >
                  <QRCodeSVG
                    value={`${window.location.origin}/verify/${family.verifyToken || family.familyId}`}
                    size={216}
                    bgColor="#F7F0E3"
                    fgColor="#5A1A2A"
                    level="M"
                  />
                </button>
                <div className="mt-2 text-[0.65rem] text-cream/60">Tap QR to enlarge for scanning</div>
                <div className="mt-4 font-display text-xl font-bold text-gold">{family.familyId}</div>
                <div className="text-sm font-medium text-cream/90">{family.headName || family.familyName}</div>
                <div className="mt-1 text-xs text-green-300">● {family.status}</div>
              </div>
            </div>
            <button onClick={() => setShowCard(false)} className="mt-3 w-full rounded-full bg-cream py-2.5 text-sm font-semibold text-maroon">
              {t.close}
            </button>
          </div>
        </div>
      )}

      {/* Enlarged QR for easier scanning */}
      {showQrZoom && family && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4" onClick={() => setShowQrZoom(false)}>
          <div className="flex w-full max-w-md flex-col items-center gap-4 rounded-2xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <QRCodeSVG
              value={`${window.location.origin}/verify/${family.verifyToken || family.familyId}`}
              size={380}
              bgColor="#FFFFFF"
              fgColor="#000000"
              level="M"
              includeMargin
              style={{ width: "100%", height: "auto", maxWidth: "380px" }}
            />
            <div className="text-center">
              <div className="font-display text-base font-bold text-maroon">{family.familyId}</div>
              <div className="text-xs text-muted-foreground">{family.headName || family.familyName}</div>
            </div>
            <button onClick={() => setShowQrZoom(false)} className="w-full rounded-full bg-maroon py-2.5 text-sm font-semibold text-cream">
              {t.close}
            </button>
          </div>
        </div>
      )}

      <RequestTransferModal open={showTransfer} onClose={() => setShowTransfer(false)} student={student} />

    </div>
  );
}
