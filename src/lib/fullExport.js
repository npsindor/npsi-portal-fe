// "Full details" export for the super admin: the columns the page chose first, then every other field the records
// have (everything the forms collected), with nested lists spread into numbered columns ("Member 2 · Mobile") and
// JSON text (older member lists, survey answers) opened up the same way. Internal values (tokens, request ids,
// search keys) are left out. Sub-admins export only the page's own columns (the server already masks those).

const SKIP = /^(passwordHash|password|sessionToken|token|.*Token|clientRequestId|typeKey|areaKey|originKey|destinationKey|recaptchaToken)$/i;
const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const MAX_ITEMS = 30;

// Headings for fields the portal uses on many forms; anything else is turned from camelCase into words.
const LABELS = {
  en: {
    id: "Record ID", familyId: "Family ID", membershipId: "Member ID", applicationId: "Application ID", studentId: "Student ID",
    familyName: "Family name", headName: "Family head", familyHeadName: "Family head", name: "Name", fullName: "Full name",
    relationship: "Relationship", gender: "Gender", dob: "Date of birth", age: "Age", mobile: "Mobile", phone: "Phone",
    contactNumber: "Contact number", email: "Email", address: "Address", city: "City", district: "District", state: "State",
    pincode: "PIN code", village: "Village", nativePlace: "Native place", gotra: "Gotra", bloodGroup: "Blood group",
    education: "Education", occupation: "Occupation", schoolCollege: "School / College", companyName: "Company",
    maritalStatus: "Marital status", photoUrl: "Photo", status: "Status", memberCount: "Members", membersData: "Member",
    members: "Member", registrationDate: "Registration date", submittedDate: "Submitted on", reviewedDate: "Reviewed on",
    adminRemarks: "Admin remarks", resultingFamilyId: "Family ID (after approval)", createdAt: "Created on", updatedAt: "Updated on",
    amount: "Amount", utr: "UTR", paymentStatus: "Payment status", paymentMethod: "Payment method", transactionId: "Transaction ID",
    message: "Message", subject: "Subject", reply: "Reply", internalNote: "Internal note", submitterIp: "IP address", ipAddress: "IP address",
    guardianName: "Guardian name", guardianMobile: "Guardian mobile", fatherName: "Father's name", motherName: "Mother's name",
    course: "Course", institution: "Institution", academicYear: "Academic year", showOnHome: "Shown on home page",
    ownerUserId: "Owner account", linkedStudentId: "Linked student", archived: "Archived", rating: "Rating", questions: "Answers",
  },
  hi: {
    id: "रिकॉर्ड आईडी", familyId: "परिवार आईडी", membershipId: "सदस्य आईडी", applicationId: "आवेदन आईडी", studentId: "विद्यार्थी आईडी",
    familyName: "परिवार का नाम", headName: "परिवार मुखिया", familyHeadName: "परिवार मुखिया", name: "नाम", fullName: "पूरा नाम",
    relationship: "रिश्ता", gender: "लिंग", dob: "जन्म तिथि", age: "आयु", mobile: "मोबाइल", phone: "फ़ोन",
    contactNumber: "संपर्क नंबर", email: "ईमेल", address: "पता", city: "शहर", district: "ज़िला", state: "राज्य",
    pincode: "पिन कोड", village: "गाँव", nativePlace: "मूल स्थान", gotra: "गोत्र", bloodGroup: "रक्त समूह",
    education: "शिक्षा", occupation: "व्यवसाय", schoolCollege: "स्कूल / कॉलेज", companyName: "कंपनी",
    maritalStatus: "वैवाहिक स्थिति", photoUrl: "फ़ोटो", status: "स्थिति", memberCount: "सदस्य", membersData: "सदस्य",
    members: "सदस्य", registrationDate: "पंजीकरण तिथि", submittedDate: "जमा तिथि", reviewedDate: "समीक्षा तिथि",
    adminRemarks: "एडमिन टिप्पणी", resultingFamilyId: "परिवार आईडी (स्वीकृति के बाद)", createdAt: "बनाया गया", updatedAt: "अपडेट",
    amount: "राशि", utr: "UTR", paymentStatus: "भुगतान स्थिति", paymentMethod: "भुगतान माध्यम", transactionId: "लेन-देन आईडी",
    message: "संदेश", subject: "विषय", reply: "उत्तर", internalNote: "आंतरिक नोट", submitterIp: "आईपी पता", ipAddress: "आईपी पता",
    guardianName: "अभिभावक का नाम", guardianMobile: "अभिभावक मोबाइल", fatherName: "पिता का नाम", motherName: "माता का नाम",
    course: "कोर्स", institution: "संस्थान", academicYear: "शैक्षणिक वर्ष", showOnHome: "होम पेज पर",
    ownerUserId: "मालिक खाता", linkedStudentId: "जुड़ा विद्यार्थी", archived: "संग्रहित", rating: "रेटिंग", questions: "उत्तर",
  },
};

const words = (key) =>
  String(key)
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/^./, (c) => c.toUpperCase());

export const fieldLabel = (key, lang = "en") => (LABELS[lang] || LABELS.en)[key] || LABELS.en[key] || words(key);

const yesNo = (value, lang) => (value ? (lang === "hi" ? "हाँ" : "Yes") : lang === "hi" ? "नहीं" : "No");
const dateTime = (value) =>
  new Date(value).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

const parseJson = (text) => {
  if (typeof text !== "string" || !/^\s*[[{]/.test(text)) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

// One record → [[key, label, value]] in field order, nested values spread into their own columns.
const flatten = (row, lang) => {
  const out = [];
  const visit = (value, key, label) => {
    if (SKIP.test(key.split(".").pop().replace(/\[\d+\]$/, ""))) return;
    const parsed = parseJson(value);
    if (parsed !== undefined) return visit(parsed, key, label);
    if (Array.isArray(value)) {
      if (value.every((item) => item === null || typeof item !== "object")) return out.push([key, label, value.filter((v) => v !== null && v !== "").join("; ")]);
      value.slice(0, MAX_ITEMS).forEach((item, i) => {
        const base = `${label} ${i + 1}`;
        if (item && typeof item === "object") for (const [k, v] of Object.entries(item)) visit(v, `${key}[${i}].${k}`, `${base} · ${fieldLabel(k, lang)}`);
        else out.push([`${key}[${i}]`, base, item]);
      });
      return;
    }
    if (value && typeof value === "object" && !(value instanceof Date)) {
      for (const [k, v] of Object.entries(value)) visit(v, `${key}.${k}`, `${label} · ${fieldLabel(k, lang)}`);
      return;
    }
    if (typeof value === "boolean") return out.push([key, label, yesNo(value, lang)]);
    if (value instanceof Date || (typeof value === "string" && ISO_DATE_TIME.test(value))) return out.push([key, label, dateTime(value)]);
    out.push([key, label, value]);
  };
  for (const [key, value] of Object.entries(row || {})) visit(value, key, fieldLabel(key, lang));
  return out;
};

// { columns, rows } for the export: the page's columns first (same headings and values), then everything else.
export const fullExport = (columns, rows, lang = "en") => {
  const chosen = new Set(columns.map((c) => c.key));
  const extra = new Map();
  const flatRows = rows.map((row) => {
    const flat = { ...row };
    for (const [key, label, value] of flatten(row, lang)) {
      if (chosen.has(key)) continue;
      if (!extra.has(key)) extra.set(key, label);
      flat[`__full.${key}`] = value;
    }
    return flat;
  });
  // Grouped: each field where it first appeared; a list's items in number order (all of Member 1, then Member 2, …).
  const roots = new Map();
  const seen = [...extra.keys()];
  seen.forEach((key, i) => {
    const root = key.split(/[.[]/)[0];
    if (!roots.has(root)) roots.set(root, i);
  });
  const sortKey = (key) => {
    const root = key.split(/[.[]/)[0];
    const index = Number(/\[(\d+)\]/.exec(key)?.[1] ?? -1);
    return [roots.get(root), index, seen.indexOf(key)];
  };
  const ordered = [...seen].sort((a, b) => {
    const [x, y] = [sortKey(a), sortKey(b)];
    return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
  });
  return { columns: [...columns, ...ordered.map((key) => ({ key: `__full.${key}`, label: extra.get(key) }))], rows: flatRows };
};
