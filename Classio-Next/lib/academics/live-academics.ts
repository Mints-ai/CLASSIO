import { createSupabaseServerClient } from "../supabase/server";
import type { AuthenticatedStaffContext } from "../auth/server-auth";
import type { EnrollmentStatus, EnrollmentTransition, StaffInvitation } from "../types/database";

type Client = Awaited<ReturnType<typeof createSupabaseServerClient>>;
export type AcademicYearSummary = { id: string; name: string; start_date: string; end_date: string; is_current?: boolean };
type AcademicYear = { id: string; name: string; start_date: string; end_date: string };
type ClassRow = { id: string; grade_code: string; name: string; subject_focus: string; academic_year_id?: string };
type Assignment = { id: string; class_id: string; staff_id: string; is_primary: boolean; academic_year_id?: string };
type StaffRow = { id: string; full_name: string; staff_role: string; title: string; is_active: boolean; email?: string; user_id?: string | null };
type Enrollment = { id: string; student_id: string; class_id: string; roll_number: string };
type Student = { id: string; full_name: string; admission_code: string };
export type AdminEnrollmentRecord = {
  id: string;
  student_id: string;
  academic_year_id: string;
  class_id: string;
  roll_number: string;
  status: EnrollmentStatus;
  enrolled_at: string;
  ended_at: string | null;
};
export type AdminStudentRecord = {
  id: string;
  full_name: string;
  admission_code: string;
  status: string;
};
export type AdminAcademicManagement = {
  years: Array<AcademicYear & { is_current: boolean }>;
  classes: Array<ClassRow & { academic_year_id: string }>;
  assignments: Array<Assignment & { academic_year_id: string }>;
  staff: Array<StaffRow & { email: string; user_id: string | null }>;
  enrollments: AdminEnrollmentRecord[];
  students: AdminStudentRecord[];
  transitions: EnrollmentTransition[];
  staffInvitations: StaffInvitation[];
};
export type AdminAcademicManagementResult = { status: "ready"; data: AdminAcademicManagement } | { status: "unavailable" };
export type LiveAcademics = {
  year: AcademicYear | null;
  classes: Array<ClassRow & { teachers: Array<{ id: string; name: string; primary: boolean }>; pupils: Array<Student & { rollNumber: string; enrollmentId: string }> }>;
  staff: StaffRow[];
};
export type AcademicResult = { status: "ready"; data: LiveAcademics } | { status: "unavailable" };
const pageSize = 500;
const maxRows = 20000;
async function readAll<T>(getPage: (start: number, end: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; offset < maxRows; offset += pageSize) {
    const { data, error } = await getPage(offset, offset + pageSize - 1);
    if (error || !data) throw new Error("Academic data unavailable");
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
  throw new Error("Academic data exceeds supported read size");
}

/** Current year only. The caller must resolve staff authorization server-side.
 * All queries use the signed-in user's existing RLS-protected session.
 * Never return contacts, DOB, guardian notes, tokens or another school's rows.
 */
export async function loadLiveAcademics(staff: AuthenticatedStaffContext, clientOverride?: Client): Promise<AcademicResult> {
  if (staff.role === "school_admin" && staff.aal !== "aal2") return { status: "unavailable" };
  try {
    const db = clientOverride ?? await createSupabaseServerClient();
    const { schoolId, staffId, role } = staff;
    const { data: year, error: yearError } = await db.from("academic_years")
      .select("id,name,start_date,end_date").eq("school_id", schoolId).eq("is_current", true).maybeSingle();
    if (yearError) return { status: "unavailable" };
    const staffRows = role === "school_admin"
      ? await readAll<StaffRow>((from, to) => db.from("school_staff")
          .select("id,full_name,staff_role,title,is_active").eq("school_id", schoolId).order("id").range(from, to))
      : [{ id: staffId, full_name: staff.fullName, staff_role: role, title: staff.title, is_active: true }];
    if (!year) return { status: "ready", data: { year: null, classes: [], staff: staffRows } };
    const [classes, assignments] = await Promise.all([
      readAll<ClassRow>((from, to) => db.from("classes").select("id,grade_code,name,subject_focus")
        .eq("school_id", schoolId).eq("academic_year_id", year.id).order("id").range(from, to)),
      readAll<Assignment>((from, to) => {
        let query = db.from("teacher_class_assignments").select("id,class_id,staff_id,is_primary")
          .eq("school_id", schoolId).eq("academic_year_id", year.id);
        if (role === "teacher") query = query.eq("staff_id", staffId);
        return query.order("id").range(from, to);
      }),
    ]);
    const allowedClasses = new Set(assignments.filter(row => row.staff_id === staffId).map(row => row.class_id));
    const visibleClasses = classes.filter(row => role === "school_admin" || allowedClasses.has(row.id));
    if (!visibleClasses.length) return { status: "ready", data: { year, classes: [], staff: staffRows } };
    // The school serves Indian primary classes. Interpret date-only enrollment bounds in IST.
    const today = new Intl.DateTimeFormat("en-CA", {timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
    const classIds = new Set(visibleClasses.map(row => row.id));
    const enrollments = (await readAll<Enrollment>((from, to) => db.from("student_enrollments")
      .select("id,student_id,class_id,roll_number").eq("school_id", schoolId).eq("academic_year_id", year.id)
      .eq("status", "active").lte("enrolled_at", today).or(`ended_at.is.null,ended_at.gte.${today}`).order("id").range(from,to)))
      .filter(row => classIds.has(row.class_id));
    const studentIds = [...new Set(enrollments.map(row => row.student_id))];
    const students: Student[] = [];
    for (let index=0;index<studentIds.length;index+=100) {
      const {data,error} = await db.from("students").select("id,full_name,admission_code")
        .eq("school_id",schoolId).eq("status","active").in("id",studentIds.slice(index,index+100));
      if (error || !data) throw new Error("Academic data unavailable");
      students.push(...data);
    }
    const names = new Map(staffRows.map(row => [row.id,row.full_name]));
    const pupils = new Map(students.map(row => [row.id,row]));
    return { status:"ready", data: {
      year, staff:staffRows,
      classes:visibleClasses.map(row => ({
        ...row,
        teachers:assignments.filter(a=>a.class_id===row.id && names.has(a.staff_id)).map(a=>({id:a.staff_id,name:names.get(a.staff_id)!,primary:a.is_primary})),
        pupils:enrollments.filter(e=>e.class_id===row.id && pupils.has(e.student_id)).map(e=>({...pupils.get(e.student_id)!,rollNumber:e.roll_number,enrollmentId:e.id}))
          .sort((a,b)=>a.rollNumber.localeCompare(b.rollNumber,undefined,{numeric:true})),
      })).sort((a,b)=>a.grade_code.localeCompare(b.grade_code,undefined,{numeric:true})),
    }};
  } catch {
    return { status: "unavailable" };
  }
}

/** Full multi-year academic, staff, and enrolment history view for AAL2 school admins. */
export async function loadAdminAcademicManagement(
  staff: AuthenticatedStaffContext,
  clientOverride?: Client
): Promise<AdminAcademicManagementResult> {
  if (staff.role !== "school_admin" || staff.aal !== "aal2") {
    return { status: "unavailable" };
  }
  try {
    const db = clientOverride ?? await createSupabaseServerClient();
    const { schoolId } = staff;
    const [years, classes, assignments, staffRows, enrollments, students] = await Promise.all([
      readAll<AcademicYear & { is_current: boolean }>((from, to) =>
        db.from("academic_years").select("id,name,start_date,end_date,is_current").eq("school_id", schoolId).order("start_date", { ascending: false }).range(from, to)
      ),
      readAll<ClassRow & { academic_year_id: string }>((from, to) =>
        db.from("classes").select("id,academic_year_id,grade_code,name,subject_focus").eq("school_id", schoolId).order("grade_code").range(from, to)
      ),
      readAll<Assignment & { academic_year_id: string }>((from, to) =>
        db.from("teacher_class_assignments").select("id,academic_year_id,class_id,staff_id,is_primary").eq("school_id", schoolId).order("id").range(from, to)
      ),
      readAll<StaffRow & { email: string; user_id: string | null }>((from, to) =>
        db.from("school_staff").select("id,user_id,staff_role,full_name,email,title,is_active").eq("school_id", schoolId).order("full_name").range(from, to)
      ),
      readAll<AdminEnrollmentRecord>((from, to) =>
        db.from("student_enrollments").select("id,student_id,academic_year_id,class_id,roll_number,status,enrolled_at,ended_at").eq("school_id", schoolId).order("enrolled_at", { ascending: false }).range(from, to)
      ),
      readAll<AdminStudentRecord>((from, to) =>
        db.from("students").select("id,full_name,admission_code,status").eq("school_id", schoolId).order("full_name").range(from, to)
      ),
    ]);

    let transitions: EnrollmentTransition[] = [];
    const { data: transitionRows, error: transitionError } = await db
      .from("enrollment_transitions")
      .select("id,transition_type,student_id,from_enrollment_id,to_enrollment_id,from_academic_year_id,to_academic_year_id,from_class_id,to_class_id,effective_date,new_roll_number,reason,created_at")
      .eq("school_id", schoolId)
      .order("created_at", { ascending: false })
      .range(0, 499);
    if (!transitionError && transitionRows) {
      transitions = transitionRows as EnrollmentTransition[];
    }

    let staffInvitations: StaffInvitation[] = [];
    const { data: inviteRows, error: inviteError } = await db
      .from("staff_invitations")
      .select("id,school_id,staff_id,staff_role,recipient_email,status,expires_at,created_at")
      .eq("school_id", schoolId)
      .order("created_at", { ascending: false })
      .range(0, 499);
    if (!inviteError && inviteRows) {
      staffInvitations = inviteRows as StaffInvitation[];
    }

    return {
      status: "ready",
      data: { years, classes, assignments, staff: staffRows, enrollments, students, transitions, staffInvitations },
    };
  } catch {
    return { status: "unavailable" };
  }
}
