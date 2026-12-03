import type { PupilRecord } from "../shared/demo-pupil-records";

export const ADMISSION_CLASSES = ["1A", "2A", "3A", "4A"] as const;
export const ADMISSION_STATUSES = ["New", "Under review", "Offered", "Waitlisted", "Not admitted", "Withdrawn", "Enrolled"] as const;
export type AdmissionStatus = (typeof ADMISSION_STATUSES)[number];

export const ADMISSION_DOCUMENTS = [
  { id: "form", label: "Application form" },
  { id: "age", label: "Age / identity proof" },
  { id: "previous", label: "Previous school records, if applicable" },
] as const;
type DocumentId = (typeof ADMISSION_DOCUMENTS)[number]["id"];

export type Admission = {
  id: string;
  reference: string;
  name: string;
  grade: string;
  guardian: string;
  contact: string;
  received: string;
  status: AdmissionStatus;
  documents: DocumentId[];
  notes: string;
  pupilId?: string;
  enrolledAt?: string;
  enrolmentTeacherId?: string;
};

export const INITIAL_ADMISSIONS: Admission[] = [
  {
    id: "sample-1", reference: "ADM-001", name: "Aarav Menon", grade: "1A", guardian: "Riya Menon",
    contact: "", received: "2026-11-23", status: "Under review", documents: ["form"], notes: "",
  },
  {
    id: "sample-2", reference: "ADM-002", name: "Sana Joseph", grade: "2A", guardian: "Leena Joseph",
    contact: "", received: "2026-11-24", status: "New", documents: [], notes: "",
  },
  {
    id: "sample-3", reference: "ADM-003", name: "Nila Raman", grade: "1A", guardian: "Vijay Raman",
    contact: "", received: "2026-11-25", status: "Offered", documents: ["form", "age", "previous"], notes: "",
  },
];

export function newAdmission(): Admission {
  const id = crypto.randomUUID();
  return {
    id, reference: `ADM-${id.slice(0, 8).toUpperCase()}`, name: "", grade: "1A",
    guardian: "", contact: "", received: new Date().toISOString().slice(0, 10),
    status: "New", documents: [], notes: "",
  };
}

export type AdmissionResult = { admissions: Admission[]; pupils: PupilRecord[] };

export function saveAdmission(
  data: AdmissionResult, draft: Admission, original?: Admission,
): AdmissionResult | string {
  const current = data.admissions.find((item) => item.id === draft.id);
  if (original && JSON.stringify(current) !== JSON.stringify(original)) return "This application has changed. Reopen it to edit.";
  if (current?.status === "Enrolled" || draft.status === "Enrolled" || draft.pupilId) return "Enrolled applications are read-only.";
  if (!ADMISSION_CLASSES.some((grade) => grade === draft.grade) || !draft.name.trim() || !draft.guardian.trim() || !draft.received) {
    return "Enter the pupil, guardian, class and application date.";
  }
  if (!ADMISSION_STATUSES.includes(draft.status)) return "Select a valid application status.";
  const admission = {
    ...draft, name: draft.name.trim(), guardian: draft.guardian.trim(),
    contact: draft.contact.trim(), notes: draft.notes.trim(),
    documents: [...new Set(draft.documents)].filter((id) => ADMISSION_DOCUMENTS.some((doc) => doc.id === id)),
  };
  return {
    pupils: data.pupils,
    admissions: current ? data.admissions.map((item) => item.id === draft.id ? admission : item) : [admission, ...data.admissions],
  };
}

export function enrolAdmission(
  data: AdmissionResult & { classTeachers?: Record<string, string> },
  admissionId: string, annualFee: number, enrolledAt = new Date().toISOString(),
): AdmissionResult | string {
  const admission = data.admissions.find((item) => item.id === admissionId);
  if (admission?.status !== "Offered") return "An application must have an offer before it can be enrolled.";
  if (!Number.isSafeInteger(annualFee) || annualFee < 0 || annualFee > 10000000) return "Enter a valid annual fee in rupees.";
  const pupilId = `p-adm-${admission.id}`;
  if (data.pupils.some((pupil) => pupil.id === pupilId)) return "This application already has a pupil record.";
  const pupil: PupilRecord = {
    id: pupilId, name: admission.name, grade: admission.grade, guardian: admission.guardian,
    attendance: "Not marked", annualFee, paidFee: 0,
  };
  return {
    admissions: data.admissions.map((item) => item.id === admissionId ? { ...item, status: "Enrolled", pupilId, enrolledAt, enrolmentTeacherId: data.classTeachers?.[admission.grade] } : item),
    pupils: [...data.pupils, pupil],
  };
}

export type EnrolmentNotice = Pick<Admission, "id" | "reference" | "name" | "grade" | "guardian" | "contact" | "received" | "pupilId" | "enrolledAt">;

export function teacherEnrolmentNotices(
  data: { admissions?: Admission[]; pupils?: PupilRecord[]; classTeachers?: Record<string, string> }, teacherId: string,
): EnrolmentNotice[] {
  const admissions = data.admissions ?? [];
  const linked = new Set(admissions.map((item) => item.pupilId).filter(Boolean));
  const candidates: EnrolmentNotice[] = admissions
    .filter((item) => item.status === "Enrolled" && item.pupilId &&
      (item.enrolmentTeacherId || data.classTeachers?.[item.grade]) === teacherId)
    .map(({ id, reference, name, grade, guardian, contact, received, pupilId, enrolledAt }) =>
      ({ id, reference, name, grade, guardian, contact, received, pupilId, enrolledAt }));
  // Older directory-only additions had a timestamp ID but no admission.
  // Recognise those real records without creating duplicate notifications.
  for (const pupil of data.pupils ?? []) {
    if (!/^p-[0-9]{13}$/.test(pupil.id) || linked.has(pupil.id) ||
        data.classTeachers?.[pupil.grade] !== teacherId) continue;
    const timestamp = new Date(Number(pupil.id.slice(2)));
    if (!Number.isFinite(timestamp.getTime())) continue;
    candidates.push({
      id: pupil.id, reference: `DIR-${pupil.id.slice(2)}`, name: pupil.name,
      grade: pupil.grade, guardian: pupil.guardian, contact: "", received: "",
      pupilId: pupil.id, enrolledAt: timestamp.toISOString(),
    });
  }
  return candidates.sort((a, b) => (b.enrolledAt ?? b.received).localeCompare(a.enrolledAt ?? a.received));
}
