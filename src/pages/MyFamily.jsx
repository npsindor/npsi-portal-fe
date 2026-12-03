import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Users, UserPlus, Pencil, Trash2, X, Mail, Phone, MapPin, GraduationCap, Briefcase, ArrowRightLeft, School, Building2, Camera, Loader2, Heart } from "lucide-react";
import StatusBadge from "@/components/StatusBadge";
import RequestTransferModal from "@/components/RequestTransferModal";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useToast } from "@/components/ui/use-toast";
import { useLang } from "@/lib/i18n";
import { resolveMyFamily } from "@/lib/resolveMyFamily";
import { sagunApi } from "@/api/sagunApi";
import { indiaToday, isPastBirthDate, latestBirthDate } from "@/lib/dates";
import { translateError } from "@/lib/registration-copy";
import { asksMaritalStatus, EDUCATION_LEVELS, educationNotAllowed, educationOptionsFor, impliesMarried, MARITAL_STATUSES, OCCUPATIONS, optionLabel, showsApprovalNote, withCurrent } from "@/lib/member-options";
import { isValidMobile, sanitizeMobile } from "@/lib/utils";
import FieldError, { focusFirstError } from "@/components/ui/field-error";

const relationships = ["Spouse", "Son", "Daughter", "Father", "Mother", "Brother", "Sister", "Younger Brother's Wife", "Daughter-in-law", "Sister-in-law", "Other"];
const genders = ["Male", "Female", "Other"];

const relLabels = {
  Spouse: { en: "Spouse", hi: "जीवनसाथी" },
  Son: { en: "Son", hi: "पुत्र" },
  Daughter: { en: "Daughter", hi: "पुत्री" },
  Father: { en: "Father", hi: "पिता" },
  Mother: { en: "Mother", hi: "माता" },
  Brother: { en: "Brother", hi: "भाई" },
  Sister: { en: "Sister", hi: "बहन" },
  "Younger Brother's Wife": { en: "Younger Brother's Wife", hi: "छोटे भाई की पत्नी" },
  "Daughter-in-law": { en: "Daughter-in-law", hi: "पुत्रवधू (बहू)" },
  "Sister-in-law": { en: "Sister-in-law", hi: "भाभी / ननद / साली" },
  Other: { en: "Other", hi: "अन्य" },
  // The account owner's own record (stored as "Head", the value the rest of the portal reads).
  Head: { en: "Self (Head)", hi: "स्वयं (मुखिया)" },
  Self: { en: "Self", hi: "स्वयं" },
};
const isOwnRelationship = (r) => ["head", "self"].includes(String(r || "").trim().toLowerCase());
const genderLabels = {
  Male: { en: "Male", hi: "पुरुष" },
  Female: { en: "Female", hi: "महिला" },
  Other: { en: "Other", hi: "अन्य" },
};

const L = {
  en: {
    family: "Family",
    title: "My Family",
    addMember: "Add Member",
    edit: "Edit",
    remove: "Remove",
    noMembers: "No members yet",
    noMembersSub: "Add your first family member to get started.",
    editMember: "Edit Member",
    addFamilyMember: "Add Family Member",
    editSub: "Update member details",
    addSub: "Fill in the member details",
    prefilled: "Filled in from your own record; change it if this member's is different.",
    name: "Name",
    namePh: "Full name",
    relationship: "Relationship",
    gender: "Gender",
    dob: "Date of Birth",
    dobNote: "4-digit year only · no future dates",
    mobile: "Mobile (10 digits)",
    email: "Email",
    education: "Education",
    occupation: "Occupation",
    schoolCollege: "School / College name",
    companyName: "Company name",
    maritalStatus: "Marital Status",
    address: "Address",
    photo: "Photo",
    photoUpload: "Upload photo",
    photoChange: "Change photo",
    photoRemove: "Remove photo",
    photoUploading: "Uploading...",
    photoHint: "JPG, PNG, WebP or GIF, up to 5 MB. This photo is shown on the home page on their birthday.",
    photoFailed: "Photo upload failed",
    photoOf: "Photo of",
    select: "Select...",
    cancel: "Cancel",
    updateMember: "Update Member",
    saving: "Saving...",
    removeTitle: "Remove Member?",
    removeConfirm: "Are you sure you want to remove",
    removeConfirm2: "from your family? This cannot be undone.",
    removing: "Removing...",
    reqNameRel: "Name and relationship are required",
    errName: "Enter the member's full name.",
    errRelationship: "Choose the relationship.",
    errEmail: "Enter a valid email address (name@example.com).",
    anniversaryDate: "Marriage Anniversary",
    addAnniversary: "Add marriage anniversary",
    anniversaryHint: "Optional. On this day the home page wishes the couple (no year shown).",
    errAnniversary: "Enter a valid anniversary date (not in the future).",
    errAnniversaryBeforeDob: "The anniversary date can't be before the date of birth.",
    headLocked: "The head of the family stays the head. Ask an administrator if the head needs to change.",
    dupName: "Duplicate name",
    dupDesc: "A member with this name already exists in your family.",
    invalidDob: "Invalid date of birth",
    year4: "Year must be 4 digits.",
    badDate: "Invalid date of birth.",
    futureDob: "Date of birth must be before today.",
    invalidMobile: "Invalid mobile",
    mobile10: "Mobile number must be 10 digits.",
    educationFrom8th: "For a spouse, father, mother, brother, sister, sister-in-law, daughter-in-law, younger brother's wife or yourself, education starts from 8th.",
    updated: "Member updated",
    updatedDesc: "updated.",
    added: "Member added",
    addedDesc: "added. The Sangathan will approve the new member shortly.",
    addedActive: "added to your family. Members aged 18+ (21+ for men) can be shown in Shagun Bandhan by ticking the box on their card.",
    pendingNote: "Waiting for admin approval. Until then this member can't be registered for events or Shagun Bandhan.",
    showOnHome: "Show my family on the home page (family heads and today's birthday wishes)",
    showOnHomeSaved: "Home page setting saved",
    linkPendingNote: "This member's mobile number or email is someone else's account (or not registered yet). Their login joins your family only after they accept in their own portal.",
    addedLinkPending: "added. Their mobile number or email will link their login to your family once they accept in their own portal.",
    transferPending: "Transfer request pending",
    failUpdate: "Failed to update member",
    failAdd: "Failed to add member",
    removed: "Member removed",
    removedDesc: "removed from your family.",
    failRemove: "Failed to remove member",
    requestTransfer: "Transfer to another family",
    sagunShow: "Show in Shagun Bandhan (matrimonial)",
    sagunHint: "Tick to open the Shagun Bandhan form filled from this member's details; add the photo and consent, then submit for approval.",
    sagunComplete: "Complete Shagun Bandhan profile",
    sagunWithdrawConfirm: "Remove this member from Shagun Bandhan? Their consent is withdrawn and the profile is hidden.",
    sagunWithdrawn: "Removed from Shagun Bandhan",
    sagunOther: "Created by another family account",
    sagunStatus: { DRAFT: "Draft", SUBMITTED: "Submitted", UNDER_REVIEW: "Under review", APPROVED: "Visible in Shagun Bandhan", REJECTED: "Rejected", INACTIVE: "Hidden" },
  },
  hi: {
    family: "परिवार",
    title: "मेरा परिवार",
    addMember: "सदस्य जोड़ें",
    edit: "संपादित करें",
    remove: "हटाएँ",
    noMembers: "अभी कोई सदस्य नहीं",
    noMembersSub: "शुरू करने के लिए अपना पहला परिवार सदस्य जोड़ें।",
    editMember: "सदस्य संपादित करें",
    addFamilyMember: "परिवार सदस्य जोड़ें",
    editSub: "सदस्य विवरण अपडेट करें",
    addSub: "सदस्य विवरण भरें",
    prefilled: "आपके अपने रिकॉर्ड से भरा गया है; इस सदस्य का अलग हो तो बदल दें।",
    name: "नाम",
    namePh: "पूरा नाम",
    relationship: "रिश्ता",
    gender: "लिंग",
    dob: "जन्म तिथि",
    dobNote: "केवल 4 अंकों का वर्ष · भविष्य की तिथि नहीं",
    mobile: "मोबाइल (10 अंक)",
    email: "ईमेल",
    education: "शिक्षा",
    occupation: "व्यवसाय",
    schoolCollege: "स्कूल / कॉलेज का नाम",
    companyName: "कंपनी का नाम",
    maritalStatus: "वैवाहिक स्थिति",
    address: "पता",
    photo: "फ़ोटो",
    photoUpload: "फ़ोटो अपलोड करें",
    photoChange: "फ़ोटो बदलें",
    photoRemove: "फ़ोटो हटाएँ",
    photoUploading: "अपलोड हो रही है...",
    photoHint: "JPG, PNG, WebP या GIF, 5 MB तक। यही फ़ोटो उनके जन्मदिन पर होम पेज पर दिखेगी।",
    photoFailed: "फ़ोटो अपलोड नहीं हो सकी",
    photoOf: "फ़ोटो:",
    select: "चुनें...",
    cancel: "रद्द करें",
    updateMember: "सदस्य अपडेट करें",
    saving: "सहेजा जा रहा है...",
    removeTitle: "सदस्य हटाएँ?",
    removeConfirm: "क्या आप वाकई",
    removeConfirm2: "को अपने परिवार से हटाना चाहते हैं? यह वापस नहीं हो सकता।",
    removing: "हटाया जा रहा है...",
    reqNameRel: "नाम और रिश्ता आवश्यक है",
    errName: "सदस्य का पूरा नाम लिखें।",
    errRelationship: "रिश्ता चुनें।",
    errEmail: "मान्य ईमेल पता लिखें (name@example.com)।",
    anniversaryDate: "विवाह वर्षगांठ",
    addAnniversary: "विवाह वर्षगांठ जोड़ें",
    anniversaryHint: "वैकल्पिक। इस दिन होम पेज पर दंपति को शुभकामनाएँ दिखती हैं (वर्ष नहीं दिखता)।",
    errAnniversary: "सही वर्षगांठ तिथि लिखें (भविष्य की नहीं)।",
    errAnniversaryBeforeDob: "वर्षगांठ की तिथि जन्म तिथि से पहले नहीं हो सकती।",
    headLocked: "परिवार के मुखिया का रिश्ता नहीं बदला जा सकता। मुखिया बदलना हो तो प्रशासक से संपर्क करें।",
    dupName: "नाम दोहराया गया",
    dupDesc: "इस नाम का सदस्य आपके परिवार में पहले से मौजूद है।",
    invalidDob: "अमान्य जन्म तिथि",
    year4: "वर्ष 4 अंकों का होना चाहिए।",
    badDate: "अमान्य जन्म तिथि।",
    futureDob: "जन्म तिथि आज से पहले की होनी चाहिए।",
    invalidMobile: "अमान्य मोबाइल",
    mobile10: "मोबाइल नंबर 10 अंकों का होना चाहिए।",
    educationFrom8th: "जीवनसाथी, पिता, माता, भाई, बहन, भाभी/ननद/साली, पुत्रवधू, छोटे भाई की पत्नी या स्वयं के लिए शिक्षा 8वीं से शुरू होती है।",
    updated: "सदस्य अपडेट हुआ",
    updatedDesc: "अपडेट हुआ।",
    added: "सदस्य जोड़ा गया",
    addedDesc: "जोड़ा गया। संगठन जल्द ही नए सदस्य को स्वीकृति देगा।",
    addedActive: "परिवार में जोड़ा गया। 18+ (पुरुष 21+) सदस्यों को उनके कार्ड पर टिक करके शगुन बंधन में दिखाया जा सकता है।",
    pendingNote: "प्रशासक की स्वीकृति की प्रतीक्षा है। तब तक यह सदस्य कार्यक्रम या शगुन बंधन में पंजीकृत नहीं हो सकता।",
    showOnHome: "मेरे परिवार को होम पेज पर दिखाएँ (परिवार प्रमुख और आज के जन्मदिन की शुभकामनाएँ)",
    showOnHomeSaved: "होम पेज की सेटिंग सहेजी गई",
    linkPendingNote: "इस सदस्य का मोबाइल नंबर या ईमेल किसी और के खाते का है (या अभी पंजीकृत नहीं है)। उनका लॉगिन आपके परिवार से तभी जुड़ेगा जब वे अपने पोर्टल में स्वीकार करेंगे।",
    addedLinkPending: "जोड़ा गया। जब वे अपने पोर्टल में स्वीकार करेंगे, तब उनका मोबाइल नंबर या ईमेल उनके लॉगिन को आपके परिवार से जोड़ देगा।",
    transferPending: "ट्रांसफर अनुरोध लंबित है",
    failUpdate: "सदस्य अपडेट करने में विफल",
    failAdd: "सदस्य जोड़ने में विफल",
    removed: "सदस्य हटाया गया",
    removedDesc: "आपके परिवार से हटाया गया।",
    failRemove: "सदस्य हटाने में विफल",
    requestTransfer: "दूसरे परिवार में ट्रांसफर",
    sagunShow: "शगुन बंधन (वैवाहिक) में दिखाएँ",
    sagunHint: "टिक करें — इस सदस्य की जानकारी से भरा शगुन बंधन फ़ॉर्म खुलेगा; फ़ोटो और सहमति जोड़कर स्वीकृति के लिए भेजें।",
    sagunComplete: "शगुन बंधन प्रोफ़ाइल पूरी करें",
    sagunWithdrawConfirm: "इस सदस्य को शगुन बंधन से हटाएँ? सहमति वापस ली जाएगी और प्रोफ़ाइल छिप जाएगी।",
    sagunWithdrawn: "शगुन बंधन से हटाया गया",
    sagunOther: "किसी अन्य परिवार खाते ने बनाया",
    sagunStatus: { DRAFT: "ड्राफ्ट", SUBMITTED: "जमा", UNDER_REVIEW: "समीक्षा में", APPROVED: "शगुन बंधन में दिख रहा है", REJECTED: "अस्वीकृत", INACTIVE: "छिपा हुआ" },
  },
};

const emptyForm = { name: "", relationship: "", gender: "", dob: "", mobile: "", email: "", education: "", occupation: "", schoolCollege: "", companyName: "", maritalStatus: "", anniversaryDate: "", address: "", photoUrl: "" };

function isDuplicateName(name, members, exceptId = null) {
  const key = name.trim().toLowerCase();
  return members.some((m) => m.id !== exceptId && m.name && m.name.trim().toLowerCase() === key);
}

function validDob(dob, t) {
  if (!dob) return { ok: true };
  const parts = dob.split("-");
  if (parts[0].length !== 4) return { ok: false, msg: t.year4 };
  const d = new Date(dob);
  if (isNaN(d.getTime())) return { ok: false, msg: t.badDate };
  if (!isPastBirthDate(dob)) return { ok: false, msg: t.futureDob };
  return { ok: true };
}

export default function MyFamily() {
  const { user } = useAuth();
  const { lang } = useLang();
  const [openTransfers, setOpenTransfers] = useState([]);
  const t = L[lang];
  const { toast } = useToast();
  const [family, setFamily] = useState(null);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [showTransfer, setShowTransfer] = useState(false);
  // Sagun eligibility per member id (age from the recorded date of birth, decided by the server).
  const [sagun, setSagun] = useState({});
  const [sagunBusy, setSagunBusy] = useState("");
  const navigate = useNavigate();
  const loadSagun = useCallback(() => {
    sagunApi.sagun
      .eligibleMembers()
      .then((data) => setSagun(Object.fromEntries((data?.members || []).map((row) => [row.id, row]))))
      .catch(() => setSagun({}));
  }, []);

  const relLabel = (r) => (r && relLabels[r] ? relLabels[r][lang] : r) || "";
  const genderLabel = (g) => (g && genderLabels[g] ? genderLabels[g][lang] : g) || "";

  const [role, setRole] = useState({ manage: true, myMemberId: null });
  const [homeBusy, setHomeBusy] = useState(false);
  // The head decides whether the family appears on the home page; on by default.
  const saveHomeVisibility = async (showOnHome) => {
    setHomeBusy(true);
    try {
      const saved = await base44.me.setHomeVisibility(showOnHome);
      setFamily((current) => (current ? { ...current, showOnHome: saved?.showOnHome ?? showOnHome } : current));
      toast({ title: t.showOnHomeSaved });
    } catch (err) {
      toast({ title: t.failUpdate, description: translateError(err.message, lang), variant: "destructive" });
    } finally {
      setHomeBusy(false);
    }
  };
  const load = async () => {
    try {
      const { family: mine, members: mems, canManageMembers, myMemberId } = await resolveMyFamily(user);
      setFamily(mine);
      setMembers(mems);
      // Only the head's login adds, edits and removes members; anyone else edits only their own record.
      setRole({ manage: canManageMembers !== false, myMemberId: myMemberId || null });
      // Undecided transfer requests: one member can have only one at a time.
      setOpenTransfers(await base44.me.transferRequests().catch(() => []));
    } catch {} finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [user]);
  useEffect(() => { if (family) loadSagun(); }, [family, members, loadSagun]);

  const transferMember = members.find((m) => m.relationship === "Head") || members[0];
  const transferPending = transferMember ? openTransfers.find((row) => row.sourceMembershipId === transferMember.membershipId) : null;

  const toggleSagun = async (member, info, on) => {
    const application = info.application;
    if (on) {
      // A hidden or rejected profile is reopened from the Sagun workspace; otherwise start one for this member.
      if (application) return navigate("/sagun/workspace");
      return navigate(`/sagun?category=${info.gender === "FEMALE" ? "bride" : "groom"}&member=${encodeURIComponent(member.id)}`);
    }
    if (!application || !window.confirm(t.sagunWithdrawConfirm)) return;
    setSagunBusy(member.id);
    try {
      await sagunApi.sagun.withdrawConsent(application.id);
      toast({ title: t.sagunWithdrawn, description: member.name });
      loadSagun();
    } catch (err) {
      toast({ title: t.sagunWithdrawn, description: err.message, variant: "destructive" });
    } finally {
      setSagunBusy("");
    }
  };

  // The owner's own record: the Head (or Self) member, else the member with the account's email.
  const ownRecord = members.find((m) => isOwnRelationship(m.relationship))
    || members.find((m) => m.email && user?.email && m.email.toLowerCase() === user.email.toLowerCase());
  // "Self (Head)" is offered for the owner's own record, and when adding while the family has no such record yet.
  // The head's own card stays the head (the server refuses a change): no other relationship to pick, and no Remove.
  const editingHead = Boolean(editing && isOwnRelationship(editing.relationship));
  const relationshipOptions = (() => {
    if (editingHead) return [editing.relationship];
    const own = editing ? editing.id === ownRecord?.id || isOwnRelationship(editing.relationship) : !ownRecord;
    const list = own ? ["Head", ...relationships] : relationships;
    return form.relationship && !list.includes(form.relationship) ? [...list, form.relationship] : list;
  })();
  const [prefilled, setPrefilled] = useState({ address: false, mobile: false });
  // Field errors of the Add / Edit Member form, shown under each field; a field's message goes once it changes.
  const [fieldErrors, setFieldErrors] = useState({ errors: {}, snapshot: {} });
  useEffect(() => {
    setFieldErrors((current) => {
      const keys = Object.keys(current.errors).filter((key) => current.errors[key] && current.snapshot[key] === form[key]);
      return keys.length === Object.keys(current.errors).length ? current : { errors: Object.fromEntries(keys.map((k) => [k, current.errors[k]])), snapshot: current.snapshot };
    });
  }, [form]);
  const fe = fieldErrors.errors;
  // A married member (a spouse, or "Married" chosen) may add their marriage anniversary; so may an adult whose marital
  // status was never filled in (older records): giving the date saves them as Married.
  const married =
    impliesMarried(form.relationship) || (asksMaritalStatus(form.relationship, form.dob) && (form.maritalStatus === "MARRIED" || !form.maritalStatus));
  const MEMBER_FIELD_IDS = { name: "member-name", relationship: "member-relationship", dob: "member-dob", mobile: "member-mobile", email: "member-email", education: "member-education", anniversaryDate: "member-anniversary" };
  const memberErr = (key) => <FieldError id={`${MEMBER_FIELD_IDS[key]}-error`} message={fe[key]} />;
  const memberBad = (key) => (fe[key] ? "field-invalid" : undefined);
  // The member's photo: uploaded as soon as it is chosen (POST /uploads), saved with the member.
  const photoInput = useRef(null);
  const [uploading, setUploading] = useState(false);
  const choosePhoto = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const { fileUrl } = await base44.integrations.Core.UploadPublicFile({ file });
      setForm((current) => ({ ...current, photoUrl: fileUrl }));
    } catch (err) {
      toast({ title: t.photoFailed, description: translateError(err.message, lang), variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  // A new member usually shares the family's address and (for children) the owner's mobile: both start filled in from
  // the owner's record (else the family's), and stay editable.
  const openAdd = () => {
    setFieldErrors({ errors: {}, snapshot: {} });
    setEditing(null);
    const address = ownRecord?.address || family?.address || "";
    const mobile = sanitizeMobile(ownRecord?.mobile || family?.contactNumber || user?.phone || "");
    setForm({ ...emptyForm, address, mobile });
    setPrefilled({ address: Boolean(address), mobile: Boolean(mobile) });
    setShowForm(true);
  };

  const openEdit = (m) => {
    setFieldErrors({ errors: {}, snapshot: {} });
    setEditing(m);
    setPrefilled({ address: false, mobile: false });
    setForm({
      name: m.name || "", relationship: m.relationship || "", gender: m.gender || "",
      dob: m.dob || "", mobile: m.mobile || "", email: m.email || "",
      education: m.education || "", occupation: m.occupation || "", schoolCollege: m.schoolCollege || "", companyName: m.companyName || "", maritalStatus: m.maritalStatus || "", anniversaryDate: m.anniversaryDate || "", address: m.address || "",
      photoUrl: m.photoUrl || "",
    });
    setShowForm(true);
  };


  const submit = async () => {
    // Every problem at once, each under its own field; the cursor goes to the first one.
    const found = {};
    if (!form.name.trim()) found.name = t.errName;
    else if (isDuplicateName(form.name, members, editing?.id)) found.name = t.dupDesc;
    if (!form.relationship) found.relationship = t.errRelationship;
    const dobCheck = validDob(form.dob, t);
    if (!dobCheck.ok) found.dob = dobCheck.msg;
    if (form.mobile && !isValidMobile(sanitizeMobile(form.mobile))) found.mobile = t.mobile10;
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) found.email = t.errEmail;
    if (married && form.anniversaryDate) {
      if (form.anniversaryDate > indiaToday() || form.anniversaryDate < "1900-01-01") found.anniversaryDate = t.errAnniversary;
      else if (form.dob && form.anniversaryDate < form.dob) found.anniversaryDate = t.errAnniversaryBeforeDob;
    }
    // An adult relative's education starts from 8th (an older record keeps what it had until it is changed).
    const educationChanged = !editing || editing.education !== form.education || editing.relationship !== form.relationship;
    if (educationChanged && educationNotAllowed(form.relationship, form.education)) found.education = t.educationFrom8th;
    if (Object.keys(found).length) {
      setFieldErrors({ errors: found, snapshot: { ...form } });
      focusFirstError(Object.keys(MEMBER_FIELD_IDS).filter((key) => found[key]).map((key) => MEMBER_FIELD_IDS[key]));
      return;
    }
    setFieldErrors({ errors: {}, snapshot: {} });

    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        relationship: form.relationship,
        gender: form.gender,
        dob: form.dob,
        mobile: sanitizeMobile(form.mobile),
        email: form.email.trim(),
        education: form.education,
        occupation: form.occupation,
        schoolCollege: form.schoolCollege.trim(),
        companyName: form.companyName.trim(),
        // A son or daughter under 18 (or without a birth date) has no marital status.
        maritalStatus: impliesMarried(form.relationship)
          ? "MARRIED"
          : asksMaritalStatus(form.relationship, form.dob)
            ? form.maritalStatus || (form.anniversaryDate ? "MARRIED" : null)
            : null,
        // Married members only (optional): shown on the home page's "Today Anniversary".
        anniversaryDate: married ? form.anniversaryDate || null : null,
        address: form.address,
        // "" removes the photo.
        photoUrl: form.photoUrl || "",
      };
      if (editing) {
        await base44.entities.FamilyMember.update(editing.id, payload);
        toast({ title: t.updated, description: `${payload.name} ${t.updatedDesc}` });
      } else {
        // The server keeps the family's member count.
        // A registered family's member is active at once; a mobile / email outside the family links their login only
        // after they accept in their own portal (linkPending).
        const created = await base44.entities.FamilyMember.create({ ...payload, familyId: family.familyId });
        const note = created?.status === "PENDING" ? t.addedDesc : created?.linkPending ? t.addedLinkPending : t.addedActive;
        toast({ title: t.added, description: `${payload.name} ${note}` });
      }
      setForm(emptyForm);
      setEditing(null);
      setShowForm(false);
      load();
    } catch (err) {
      const message = translateError(err.message, lang);
      // A contact that is someone else's: shown under the mobile and email fields too.
      if (/mobile number or email|मोबाइल नंबर या ईमेल/i.test(message)) setFieldErrors({ errors: { mobile: message, email: message }, snapshot: { ...form } });
      toast({ title: editing ? t.failUpdate : t.failAdd, description: message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const removeMember = async () => {
    const m = confirmRemove;
    if (!m) return;
    setSubmitting(true);
    try {
      await base44.entities.FamilyMember.delete(m.id);
      toast({ title: t.removed, description: `${m.name} ${t.removedDesc}` });
      setConfirmRemove(null);
      load();
    } catch (err) {
      toast({ title: t.failRemove, description: err.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div className="flex h-64 items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-4 border-gold/30 border-t-maroon" /></div>;

  const locale = lang === "hi" ? "hi-IN" : "en-IN";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-gold">
            <span className="h-1.5 w-1.5 rounded-full bg-gold" />
            {family?.familyName || t.family}
          </div>
          <h1 className="mt-1.5 font-display text-3xl font-semibold tracking-tight text-maroon">{t.title}</h1>
          {family && <p className="mt-1 text-sm text-muted-foreground">{family.familyName} · {family.familyId}</p>}
          {family && role.manage && (
            <label className="mt-2 inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                className="h-4 w-4 accent-maroon"
                checked={family.showOnHome !== false}
                disabled={homeBusy}
                onChange={(e) => saveHomeVisibility(e.target.checked)}
              />
              <span>{t.showOnHome}</span>
            </label>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {/* Members are added to an approved family only (a Student account has none; the server refuses it too). */}
          {family && role.manage && (
            <button onClick={openAdd} className="inline-flex items-center justify-center gap-1.5 rounded-full bg-maroon px-5 py-2.5 text-sm font-semibold text-cream shadow-sm transition hover:bg-maroon-dark">
              <UserPlus className="h-4 w-4" /> {t.addMember}
            </button>
          )}
          {transferPending ? (
            <span role="status" className="inline-flex items-center justify-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-5 py-2.5 text-sm font-semibold text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
              <ArrowRightLeft className="h-4 w-4" /> {t.transferPending} ({transferPending.requestId})
            </span>
          ) : (
            <button onClick={() => setShowTransfer(true)} className="inline-flex items-center justify-center gap-1.5 rounded-full border border-gold/50 px-5 py-2.5 text-sm font-semibold text-maroon transition hover:bg-gold/10">
              <ArrowRightLeft className="h-4 w-4" /> {t.requestTransfer}
            </button>
          )}
        </div>
      </div>

      {/* Member grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {members.map((m) => (
          <div key={m.id} className="premium-card group p-5 transition hover:-translate-y-0.5 hover:shadow-lg">
            <div className="flex items-start gap-3">
              {m.photoUrl ? (
                <img src={m.photoUrl} alt={`${t.photoOf} ${m.name}`} loading="lazy" className="h-14 w-14 shrink-0 rounded-2xl object-cover ring-1 ring-gold/40" />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-maroon/10 ring-1 ring-gold/20">
                  <Users className="h-6 w-6 text-maroon" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold text-foreground">{m.name}</div>
                <div className="text-xs text-muted-foreground">{relLabel(m.relationship)}{m.gender ? ` · ${genderLabel(m.gender)}` : ""}{m.maritalStatus ? ` · ${optionLabel(MARITAL_STATUSES, m.maritalStatus, lang)}` : ""}</div>
                {m.membershipId && <div className="mt-0.5 font-mono text-[0.65rem] font-medium text-maroon">{m.membershipId}</div>}
              </div>
              <StatusBadge status={m.status} />
            </div>
            {showsApprovalNote(m) && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">{t.pendingNote}</p>}
            {m.linkPending && m.status !== "PENDING" && <p className="mt-3 rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-900 dark:bg-sky-950/40 dark:text-sky-200">{t.linkPendingNote}</p>}
            <div className="mt-4 space-y-1.5 text-xs text-muted-foreground">
              {m.dob && <div className="flex items-center gap-1.5"><span className="font-medium text-foreground/70">{t.dob}:</span> {new Date(m.dob).toLocaleDateString(locale)}</div>}
              {m.anniversaryDate && <div className="flex items-center gap-1.5"><Heart className="h-3 w-3 text-gold" /> <span className="font-medium text-foreground/70">{t.anniversaryDate}:</span> {new Date(`${m.anniversaryDate}T00:00:00Z`).toLocaleDateString(locale, { timeZone: "UTC" })}</div>}
              {m.mobile && <div className="flex items-center gap-1.5"><Phone className="h-3 w-3 text-gold" /> {m.mobile}</div>}
              {m.email && <div className="flex items-center gap-1.5 truncate"><Mail className="h-3 w-3 shrink-0 text-gold" /> <span className="truncate">{m.email}</span></div>}
              {m.education && <div className="flex items-center gap-1.5"><GraduationCap className="h-3 w-3 text-gold" /> {optionLabel(EDUCATION_LEVELS, m.education, lang)}</div>}
              {m.occupation && <div className="flex items-center gap-1.5"><Briefcase className="h-3 w-3 text-gold" /> {optionLabel(OCCUPATIONS, m.occupation, lang)}</div>}
              {m.schoolCollege && <div className="flex items-center gap-1.5"><School className="h-3 w-3 shrink-0 text-gold" /> <span className="truncate">{m.schoolCollege}</span></div>}
              {m.companyName && <div className="flex items-center gap-1.5"><Building2 className="h-3 w-3 shrink-0 text-gold" /> <span className="truncate">{m.companyName}</span></div>}
              {m.address && <div className="flex items-center gap-1.5"><MapPin className="h-3 w-3 text-gold" /> {m.address}</div>}
            </div>
            {/* A married member without an anniversary: one tap opens Edit to add it (home page "Today Anniversary"). */}
            {!m.anniversaryDate && (role.manage || m.id === role.myMemberId) && (impliesMarried(m.relationship) || m.maritalStatus === "MARRIED" || (isOwnRelationship(m.relationship) && !m.maritalStatus)) && (
              <button type="button" onClick={() => openEdit(m)} className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-gold/15 px-3 py-1.5 text-xs font-semibold text-maroon transition hover:bg-gold/25">
                <Heart className="h-3 w-3" aria-hidden="true" /> {t.addAnniversary}
              </button>
            )}
            <SagunToggle member={m} info={sagun[m.id]} t={t} busy={sagunBusy === m.id} onToggle={toggleSagun} />
            <div className="mt-4 flex gap-2">
              {(role.manage || m.id === role.myMemberId) && (
              <button onClick={() => openEdit(m)} className="inline-flex flex-1 items-center justify-center gap-1 rounded-full border border-gold/40 px-3 py-1.5 text-xs font-semibold text-maroon transition hover:bg-gold/10">
                <Pencil className="h-3 w-3" /> {t.edit}
              </button>
              )}
              {role.manage && !isOwnRelationship(m.relationship) && (
                <button onClick={() => setConfirmRemove(m)} className="inline-flex flex-1 items-center justify-center gap-1 rounded-full border border-destructive/30 px-3 py-1.5 text-xs font-semibold text-destructive transition hover:bg-destructive/5">
                  <Trash2 className="h-3 w-3" /> {t.remove}
                </button>
              )}
            </div>
          </div>
        ))}
        {members.length === 0 && (
          <div className="col-span-full flex flex-col items-center justify-center rounded-2xl border border-dashed border-border p-14 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-maroon/5">
              <Users className="h-6 w-6 text-muted-foreground" />
            </div>
            <div className="mt-3 text-sm font-semibold text-foreground">{t.noMembers}</div>
            <p className="mt-1 text-xs text-muted-foreground">{t.noMembersSub}</p>
            {family && (
              <button onClick={openAdd} className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-maroon px-4 py-2 text-xs font-semibold text-cream hover:bg-maroon-dark">
                <UserPlus className="h-3.5 w-3.5" /> {t.addMember}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Add / Edit modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-maroon/60 p-0 backdrop-blur-sm sm:items-center sm:p-4" onClick={() => setShowForm(false)}>
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-gold/40 bg-card shadow-2xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="sticky top-0 flex items-center justify-between border-b border-gold/20 bg-card px-6 py-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-maroon">{editing ? t.editMember : t.addFamilyMember}</h2>
                <p className="text-xs text-muted-foreground">{editing ? t.editSub : t.addSub}</p>
              </div>
              <button onClick={() => setShowForm(false)} className="rounded-full p-1.5 text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>
            </div>
            <div className="grid gap-3 px-6 py-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t.photo}</span>
                <div className="mt-1.5 flex items-center gap-4">
                  {form.photoUrl ? (
                    <img src={form.photoUrl} alt={`${t.photoOf} ${form.name}`} data-testid="member-photo-preview" className="h-20 w-20 shrink-0 rounded-2xl object-cover ring-2 ring-gold/50" />
                  ) : (
                    <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-maroon/10 ring-1 ring-gold/20"><Camera className="h-7 w-7 text-maroon/60" /></div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <input ref={photoInput} id="member-photo" type="file" accept="image/jpeg,image/png,image/webp,image/gif" aria-label={t.photoUpload} className="hidden" onChange={choosePhoto} />
                    <button type="button" onClick={() => photoInput.current?.click()} disabled={uploading} className="inline-flex items-center gap-1.5 rounded-full border border-gold/50 px-4 py-2 text-xs font-semibold text-maroon hover:bg-gold/10 disabled:opacity-60">
                      {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
                      {uploading ? t.photoUploading : form.photoUrl ? t.photoChange : t.photoUpload}
                    </button>
                    {form.photoUrl && !uploading && (
                      <button type="button" onClick={() => setForm({ ...form, photoUrl: "" })} className="inline-flex items-center gap-1.5 rounded-full border border-destructive/30 px-4 py-2 text-xs font-semibold text-destructive hover:bg-destructive/5">
                        <Trash2 className="h-3.5 w-3.5" /> {t.photoRemove}
                      </button>
                    )}
                  </div>
                </div>
                <p className="mt-1.5 text-[0.65rem] text-muted-foreground">{t.photoHint}</p>
              </div>
              <div className={`sm:col-span-2 ${memberBad("name") || ""}`}>
                <label htmlFor="member-name" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t.name} *</label>
                <input id="member-name" aria-invalid={Boolean(fe.name)} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={t.namePh} className="mt-1.5 w-full rounded-xl border border-border bg-cream px-3 py-2 text-sm outline-none focus:border-maroon focus:ring-1 focus:ring-maroon" />
                {memberErr("name")}
              </div>
              <div className={memberBad("relationship")}>
                <label htmlFor="member-relationship" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t.relationship} *</label>
                <select id="member-relationship" aria-label={t.relationship} value={form.relationship} disabled={editingHead} onChange={(e) => { const relationship = e.target.value; setForm({ ...form, relationship, education: educationNotAllowed(relationship, form.education) ? "" : form.education }); }} className="mt-1.5 w-full rounded-xl border border-border bg-cream px-3 py-2 text-sm outline-none focus:border-maroon disabled:opacity-70">
                  {!editingHead && <option value="">{t.select}</option>}
                  {relationshipOptions.map((r) => <option key={r} value={r}>{relLabel(r)}</option>)}
                </select>
                {editingHead && <p className="mt-1 text-xs text-muted-foreground">{t.headLocked}</p>}
                {memberErr("relationship")}
              </div>
              <div>
                <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t.gender}</label>
                <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} className="mt-1.5 w-full rounded-xl border border-border bg-cream px-3 py-2 text-sm outline-none focus:border-maroon">
                  <option value="">{t.select}</option>
                  {genders.map((g) => <option key={g} value={g}>{genderLabel(g)}</option>)}
                </select>
              </div>
              <div className={memberBad("dob")}>
                <label htmlFor="member-dob" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t.dob}</label>
                <input id="member-dob" aria-invalid={Boolean(fe.dob)} type="date" max={latestBirthDate()} value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} className="mt-1.5 w-full rounded-xl border border-border bg-cream px-3 py-2 text-sm outline-none focus:border-maroon focus:ring-1 focus:ring-maroon" />
                {fe.dob ? memberErr("dob") : <p className="mt-1 text-[0.65rem] text-muted-foreground">{t.dobNote}</p>}
              </div>
              <div className={memberBad("mobile")}>
                <label htmlFor="member-mobile" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t.mobile}</label>
                <input id="member-mobile" aria-label={t.mobile} type="tel" inputMode="numeric" maxLength={16} value={form.mobile} onChange={(e) => { setForm({ ...form, mobile: sanitizeMobile(e.target.value) }); setPrefilled((p) => ({ ...p, mobile: false })); }} placeholder="9876543210" className="mt-1.5 w-full rounded-xl border border-border bg-cream px-3 py-2 text-sm outline-none focus:border-maroon focus:ring-1 focus:ring-maroon" />
                {prefilled.mobile && <p className="mt-1 text-[0.65rem] text-muted-foreground">{t.prefilled}</p>}
                {memberErr("mobile")}
              </div>
              <div className={memberBad("email")}>
                <label htmlFor="member-email" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t.email}</label>
                <input id="member-email" aria-invalid={Boolean(fe.email)} type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="name@example.com" className="mt-1.5 w-full rounded-xl border border-border bg-cream px-3 py-2 text-sm outline-none focus:border-maroon focus:ring-1 focus:ring-maroon" />
                {memberErr("email")}
              </div>
              {[
                ["education", t.education, educationOptionsFor(form.relationship)],
                ["occupation", t.occupation, OCCUPATIONS],
              ].map(([key, label, options]) => (
                <div key={key} className={key === "education" ? memberBad("education") : undefined}>
                  <label htmlFor={`member-${key}`} className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</label>
                  <select id={`member-${key}`} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className="mt-1.5 w-full rounded-xl border border-border bg-cream px-3 py-2 text-sm outline-none focus:border-maroon">
                    <option value="">{t.select}</option>
                    {withCurrent(options, form[key]).map((o) => <option key={o.value} value={o.value}>{lang === "hi" ? o.hi : o.en}</option>)}
                  </select>
                  {key === "education" && memberErr("education")}
                </div>
              ))}
              {[
                ["schoolCollege", t.schoolCollege],
                ["companyName", t.companyName],
              ].map(([key, label]) => (
                <div key={key}>
                  <label htmlFor={`member-${key}`} className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</label>
                  <input id={`member-${key}`} maxLength={255} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className="mt-1.5 w-full rounded-xl border border-border bg-cream px-3 py-2 text-sm outline-none focus:border-maroon focus:ring-1 focus:ring-maroon" />
                </div>
              ))}
              {[
                ...(asksMaritalStatus(form.relationship, form.dob) ? [["maritalStatus", t.maritalStatus, MARITAL_STATUSES]] : []),
              ].map(([key, label, options]) => (
                <div key={key}>
                  <label htmlFor={`member-${key}`} className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</label>
                  <select id={`member-${key}`} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className="mt-1.5 w-full rounded-xl border border-border bg-cream px-3 py-2 text-sm outline-none focus:border-maroon">
                    <option value="">{t.select}</option>
                    {withCurrent(options, form[key]).map((o) => <option key={o.value} value={o.value}>{lang === "hi" ? o.hi : o.en}</option>)}
                  </select>
                </div>
              ))}
              {married && (
                <div className={memberBad("anniversaryDate")}>
                  <label htmlFor="member-anniversary" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t.anniversaryDate}</label>
                  <input id="member-anniversary" aria-invalid={Boolean(fe.anniversaryDate)} type="date" min={form.dob || "1900-01-01"} max={indiaToday()} value={form.anniversaryDate || ""} onChange={(e) => setForm({ ...form, anniversaryDate: e.target.value })} className="mt-1.5 w-full rounded-xl border border-border bg-cream px-3 py-2 text-sm outline-none focus:border-maroon focus:ring-1 focus:ring-maroon" />
                  {fe.anniversaryDate ? memberErr("anniversaryDate") : <p className="mt-1 text-[0.65rem] text-muted-foreground">{t.anniversaryHint}</p>}
                </div>
              )}
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t.address}</label>
                <input id="member-address" aria-label={t.address} value={form.address} onChange={(e) => { setForm({ ...form, address: e.target.value }); setPrefilled((p) => ({ ...p, address: false })); }} className="mt-1.5 w-full rounded-xl border border-border bg-cream px-3 py-2 text-sm outline-none focus:border-maroon focus:ring-1 focus:ring-maroon" />
                {prefilled.address && <p className="mt-1 text-[0.65rem] text-muted-foreground">{t.prefilled}</p>}
              </div>
            </div>
            <div className="sticky bottom-0 flex gap-2 border-t border-gold/20 bg-card px-6 py-4">
              <button onClick={() => setShowForm(false)} className="flex-1 rounded-full border border-gold/40 px-4 py-2.5 text-sm font-semibold text-maroon hover:bg-gold/10">{t.cancel}</button>
              <button onClick={submit} disabled={submitting || uploading} className="flex-1 rounded-full bg-maroon px-4 py-2.5 text-sm font-semibold text-cream hover:bg-maroon-dark disabled:opacity-60">
                {submitting ? t.saving : editing ? t.updateMember : t.addMember}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Remove confirm */}
      {confirmRemove && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-maroon/60 p-4 backdrop-blur-sm" onClick={() => setConfirmRemove(null)}>
          <div className="w-full max-w-sm rounded-2xl border border-gold/40 bg-card p-6 text-center shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-destructive/10">
              <Trash2 className="h-6 w-6 text-destructive" />
            </div>
            <h3 className="mt-4 font-display text-lg font-semibold text-maroon">{t.removeTitle}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{t.removeConfirm} <span className="font-semibold text-foreground">{confirmRemove.name}</span> {t.removeConfirm2}</p>
            <div className="mt-5 flex gap-2">
              <button onClick={() => setConfirmRemove(null)} className="flex-1 rounded-full border border-gold/40 px-4 py-2.5 text-sm font-semibold text-maroon hover:bg-gold/10">{t.cancel}</button>
              <button onClick={removeMember} disabled={submitting} className="flex-1 rounded-full bg-destructive px-4 py-2.5 text-sm font-semibold text-cream hover:bg-destructive/90 disabled:opacity-60">
                {submitting ? t.removing : t.remove}
              </button>
            </div>
          </div>
        </div>
      )}
      <RequestTransferModal
        open={showTransfer}
        onClose={() => setShowTransfer(false)}
        onSubmitted={(created) => setOpenTransfers((rows) => [created, ...rows])}
        family={family}
        membershipId={transferMember?.membershipId}
      />
    </div>
  );
}

// "Show in Shagun Bandhan" for one member: shown when the member is old enough (or already has a profile).
function SagunToggle({ member, info, t, busy, onToggle }) {
  if (!info) return null;
  const application = info.application;
  // A spouse, father or mother is married by the relationship: no Shagun Bandhan box (the server refuses it too).
  if (!application && impliesMarried(member.relationship)) return null;
  const active = Boolean(application) && !["INACTIVE", "REJECTED"].includes(application.status);
  if (!active && !info.eligible && !application) return null;
  const locked = Boolean(application) && !application.mine;
  const id = `sagun-${member.id}`;
  return (
    <div className="mt-4 rounded-xl border border-gold/30 bg-gold/5 p-3 text-xs">
      <label htmlFor={id} className="flex cursor-pointer items-start gap-2">
        <input id={id} type="checkbox" className="mt-0.5 h-4 w-4 accent-[#102A43]" checked={active} disabled={busy || locked} onChange={(event) => onToggle(member, info, event.target.checked)} />
        <span>
          <span className="font-semibold text-foreground">{t.sagunShow}</span>
          {application && <span className="ml-2 rounded-full bg-maroon/10 px-2 py-0.5 font-semibold text-maroon">{t.sagunStatus[application.status] || application.status}</span>}
          {!application && <span className="mt-0.5 block text-muted-foreground">{t.sagunHint}</span>}
          {locked && <span className="mt-0.5 block text-muted-foreground">{t.sagunOther}</span>}
        </span>
      </label>
      {active && application.status === "DRAFT" && application.mine && (
        <Link to="/sagun/workspace" className="mt-2 inline-block font-semibold text-maroon underline">
          {t.sagunComplete}
        </Link>
      )}
    </div>
  );
}
