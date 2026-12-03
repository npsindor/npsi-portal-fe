import MemberAvatar from "@/components/MemberAvatar";
import StatusBadge from "@/components/StatusBadge";
import { EDUCATION_LEVELS, MARITAL_STATUSES, OCCUPATIONS, optionLabel } from "@/lib/member-options";

// Everything a family entered for one member (Add / Edit Member on My Family), for administrators: photo, ids,
// relationship, gender, date of birth with age, marital status, contact, education, work, address and when it was
// added. Empty fields show "—" so an admin sees what is missing.
const COPY = {
  en: {
    membershipId: "Member ID", familyId: "Family ID", relationship: "Relationship", gender: "Gender", dob: "Date of birth", age: "years",
    marital: "Marital status", anniversary: "Marriage anniversary", mobile: "Mobile", email: "Email", education: "Education", occupation: "Occupation", school: "School / College",
    company: "Company", address: "Address", added: "Added on", updated: "Last updated", linkedStudent: "Linked student record",
    genders: { Male: "Male", Female: "Female", Other: "Other" },
  },
  hi: {
    membershipId: "सदस्य आईडी", familyId: "परिवार आईडी", relationship: "रिश्ता", gender: "लिंग", dob: "जन्म तिथि", age: "वर्ष",
    marital: "वैवाहिक स्थिति", anniversary: "विवाह वर्षगांठ", mobile: "मोबाइल", email: "ईमेल", education: "शिक्षा", occupation: "व्यवसाय", school: "स्कूल / कॉलेज",
    company: "कंपनी", address: "पता", added: "जोड़ा गया", updated: "अंतिम अपडेट", linkedStudent: "जुड़ा विद्यार्थी रिकॉर्ड",
    genders: { Male: "पुरुष", Female: "महिला", Other: "अन्य" },
  },
};

// Whole years on today's India date, or null.
export const memberAge = (dob, today = new Date()) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dob || ""));
  if (!match) return null;
  const india = new Date(today.getTime() + 5.5 * 3600e3);
  const [y, m, d] = [india.getUTCFullYear(), india.getUTCMonth() + 1, india.getUTCDate()];
  const age = y - Number(match[1]) - (m < Number(match[2]) || (m === Number(match[2]) && d < Number(match[3])) ? 1 : 0);
  return age >= 0 ? age : null;
};

export const memberDetailCopy = (lang) => COPY[lang] || COPY.en;

export const formatDob = (dob, lang) => {
  if (!dob) return "";
  const date = new Date(`${String(dob).slice(0, 10)}T00:00:00Z`);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : String(dob);
};

export default function MemberDetails({ member, lang = "en", showFamily = false }) {
  const t = memberDetailCopy(lang);
  const locale = lang === "hi" ? "hi-IN" : "en-IN";
  const age = memberAge(member.dob);
  const when = (value) => (value ? new Date(value).toLocaleString(locale, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
  const rows = [
    [t.membershipId, member.membershipId],
    ...(showFamily ? [[t.familyId, member.familyId]] : []),
    [t.relationship, member.relationship],
    [t.gender, t.genders[member.gender] || member.gender],
    [t.dob, member.dob ? `${formatDob(member.dob, lang)}${age !== null ? ` (${age} ${t.age})` : ""}` : ""],
    [t.marital, optionLabel(MARITAL_STATUSES, member.maritalStatus, lang)],
    ...(member.anniversaryDate ? [[t.anniversary, formatDob(member.anniversaryDate, lang)]] : []),
    [t.mobile, member.mobile],
    [t.email, member.email],
    [t.education, optionLabel(EDUCATION_LEVELS, member.education, lang)],
    [t.occupation, optionLabel(OCCUPATIONS, member.occupation, lang)],
    [t.school, member.schoolCollege],
    [t.company, member.companyName],
    [t.address, member.address],
    ...(member.linkedStudentId ? [[t.linkedStudent, member.linkedStudentId]] : []),
    [t.added, when(member.createdAt)],
    [t.updated, when(member.updatedAt)],
  ];
  return (
    <div className="rounded-xl border border-border bg-card p-3" data-testid={`member-details-${member.id}`}>
      <div className="flex items-center gap-3">
        <MemberAvatar name={member.name || "?"} photoUrl={member.photoUrl} size={48} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-foreground">{member.name}</div>
          <div className="text-xs text-muted-foreground">{[member.relationship, member.membershipId].filter(Boolean).join(" · ")}</div>
        </div>
        <StatusBadge status={member.status} />
      </div>
      <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-1.5 text-xs sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label} className="flex min-w-0 gap-1.5">
            <dt className="shrink-0 text-muted-foreground">{label}:</dt>
            <dd className={`min-w-0 break-words ${value ? "font-medium text-foreground" : "text-muted-foreground"}`}>{value || "—"}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
