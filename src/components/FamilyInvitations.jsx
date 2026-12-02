import React, { useEffect, useState } from "react";
import { Loader2, UserCheck, UserX } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useLang } from "@/lib/i18n";
import { useToast } from "@/components/ui/use-toast";

const COPY = {
  en: {
    title: "A family added you as a member",
    body: "{family} ({familyId}{village}) added your mobile number or email to their member \"{name}\" ({relationship}). Accept to join this family on the portal. If this isn't you, choose \"This isn't me\" and your number or email is removed from that member.",
    accept: "Accept and join",
    decline: "This isn't me",
    joined: "You joined the family",
    declined: "Removed your contact from that member",
    failed: "Couldn't update the invitation",
  },
  hi: {
    title: "एक परिवार ने आपको सदस्य के रूप में जोड़ा है",
    body: "{family} ({familyId}{village}) ने अपने सदस्य \"{name}\" ({relationship}) में आपका मोबाइल नंबर या ईमेल जोड़ा है। पोर्टल पर इस परिवार से जुड़ने के लिए स्वीकार करें। यदि यह आप नहीं हैं, तो \"यह मैं नहीं हूँ\" चुनें — उस सदस्य से आपका नंबर या ईमेल हटा दिया जाएगा।",
    accept: "स्वीकार करें और जुड़ें",
    decline: "यह मैं नहीं हूँ",
    joined: "आप परिवार से जुड़ गए",
    declined: "उस सदस्य से आपका संपर्क हटा दिया गया",
    failed: "आमंत्रण अपडेट नहीं हो सका",
  },
};
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? "");

// Shown to the person whose own (verified) mobile / email a family typed in for one of its members. Their login joins
// that family only when they accept here; nobody can be pulled into a family without their own yes.
export default function FamilyInvitations({ onJoined }) {
  const { lang } = useLang();
  const t = COPY[lang] || COPY.en;
  const { toast } = useToast();
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(null);

  useEffect(() => {
    let alive = true;
    base44.me
      .familyInvitations()
      .then((list) => alive && setRows(Array.isArray(list) ? list : []))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  if (!rows.length) return null;

  const act = async (row, accept) => {
    setBusy(`${row.memberId}:${accept}`);
    try {
      if (accept) await base44.me.acceptFamilyInvitation(row.memberId);
      else await base44.me.declineFamilyInvitation(row.memberId);
      setRows((list) => list.filter((item) => item.memberId !== row.memberId));
      toast({ title: accept ? t.joined : t.declined, description: row.familyName || row.familyId });
      if (accept) onJoined?.();
    } catch (error) {
      toast({ title: t.failed, description: error.message, variant: "destructive" });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-3">
      {rows.map((row) => (
        <div key={row.memberId} role="status" className="rounded-2xl border border-gold/40 bg-gold/10 p-5">
          <h3 className="font-display text-base font-semibold text-maroon">{t.title}</h3>
          <p className="mt-1 text-sm text-foreground/80">
            {fill(t.body, {
              family: row.familyName || row.headName || row.familyId,
              familyId: row.familyId,
              village: row.village ? ` · ${row.village}` : "",
              name: row.memberName,
              relationship: row.relationship,
            })}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() => act(row, true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-maroon px-4 py-2 text-xs font-semibold text-cream hover:bg-maroon-dark disabled:opacity-60"
            >
              {busy === `${row.memberId}:true` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserCheck className="h-3.5 w-3.5" />}
              <span>{t.accept}</span>
            </button>
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() => act(row, false)}
              className="inline-flex items-center gap-1.5 rounded-full border border-maroon/40 px-4 py-2 text-xs font-semibold text-maroon hover:bg-maroon/5 disabled:opacity-60"
            >
              {busy === `${row.memberId}:false` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserX className="h-3.5 w-3.5" />}
              <span>{t.decline}</span>
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
