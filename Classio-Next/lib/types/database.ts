/**
 * Manually maintained TypeScript database types for CLASSIO Phase 1-3.
 * Aligned with deployed migrations:
 *   - 202612020001_core_schools_staff_academics.sql
 *   - 202612020002_families_guardians_links_invitations.sql
 *   - 202612020003_invitation_redemption_and_device_rpcs.sql
 *
 * NOTE: Not CLI-generated. Replace with `supabase gen types typescript` in later phases
 * once automated type generation is introduced.
 */

export type SchoolStatus = "active" | "suspended" | "archived";
export type UserRole = "school_admin" | "teacher" | "family";
export type UserProfileStatus = "invited" | "active" | "disabled";
export type StaffRole = "school_admin" | "teacher";
export type AdmissionStatus = "new" | "under_review" | "offered" | "waitlisted" | "not_admitted" | "withdrawn" | "enrolled";
export type FeeCharge={id:string;school_id:string;enrollment_id:string;label:string;due_date:string;amount_paise:number;created_at:string;payment_version:number};
export type FeePayment={id:string;school_id:string;charge_id:string;request_id:string;amount_paise:number;paid_on:string;method:string;reference:string;recorded_by:string;created_at:string};
export type TransportRoute={id:string;school_id:string;name:string;vehicle:string;driver_name:string;driver_phone:string;trip_status:string;notice:string;updated_at:string};
export type TransportAssignment={school_id:string;enrollment_id:string;route_id:string;stop_name:string;pickup_time:string|null;dropoff_time:string|null};
export type TransportBoarding={school_id:string;enrollment_id:string;trip_date:string;status:string;recorded_by:string;updated_at:string};
export type AssessmentResult={id:string;school_id:string;enrollment_id:string;subject:string;assessment:string;assessment_date:string;score:number;max_score:number;recorded_by:string;updated_at:string};
export type FamilyFee={id:string;label:string;due_date:string;amount_paise:number;paid_paise:number};
export type FamilyTransport={route_name:string;vehicle:string;driver_name:string;driver_phone:string;stop_name:string;pickup_time:string|null;dropoff_time:string|null;trip_status:string;notice:string;boarding_status:string};
export type FamilyAssessment=Pick<AssessmentResult,"id"|"subject"|"assessment"|"assessment_date"|"score"|"max_score">;
export type FamilyChild={student_id:string;enrollment_id:string;school_id:string;academic_year_id:string;class_id:string;class_name:string;pupil_name:string;roll_number:string};
export type TimetablePeriod = {id:string;school_id:string;academic_year_id:string;class_id:string;teacher_id:string;day_of_week:number;start_minute:number;end_minute:number;subject:string;title:string;room:string;description:string;updated_at:string};
export type AttendanceStatus = "present" | "absent" | "not_marked";
export type FamilyStatus = "pending" | "active" | "suspended" | "archived";
export type FamilyStudentLinkStatus = "pending" | "verified" | "revoked";

// Phase 4 reads these existing migration-owned tables. Write contracts remain
// deliberately unexposed until the relevant operations are reviewed.
type ReadTable<Row> = { Row: Row; Insert: never; Update: never; Relationships: [] };

export interface Database {
  public: {
    Tables: {
      schools: {
        Row: {
          id: string;
          code: string;
          name: string;
          status: SchoolStatus;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          code: string;
          name: string;
          status?: SchoolStatus;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          code?: string;
          name?: string;
          status?: SchoolStatus;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_profiles: {
        Row: {
          id: string;
          school_id: string;
          role: UserRole;
          full_name: string;
          email: string | null;
          phone: string | null;
          status: UserProfileStatus;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          school_id: string;
          role: UserRole;
          full_name: string;
          email?: string | null;
          phone?: string | null;
          status?: UserProfileStatus;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          full_name?: string;
          phone?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      school_staff: {
        Row: {
          id: string;
          school_id: string;
          user_id: string | null;
          staff_role: StaffRole;
          full_name: string;
          email: string;
          title: string;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          school_id: string;
          user_id?: string | null;
          staff_role: StaffRole;
          full_name: string;
          email: string;
          title?: string;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          full_name?: string;
          email?: string;
          title?: string;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      academic_years: ReadTable<{
        id: string; school_id: string; name: string; start_date: string;
        end_date: string; is_current: boolean; created_at: string;
      }>;
      classes: ReadTable<{
        id: string; school_id: string; academic_year_id: string; grade_code: string;
        name: string; subject_focus: string; created_at: string;
      }>;
      teacher_class_assignments: ReadTable<{
        id: string; school_id: string; academic_year_id: string; class_id: string;
        staff_id: string; is_primary: boolean; assigned_at: string;
      }>;
      students: ReadTable<{
        id: string; school_id: string; admission_code: string; full_name: string;
        date_of_birth: string | null; status: "active" | "inactive" | "graduated" | "transferred";
        created_at: string; updated_at: string;
      }>;
      student_enrollments: ReadTable<{
        id: string; school_id: string; student_id: string; academic_year_id: string;
        class_id: string; roll_number: string; status: "active" | "promoted" | "completed" | "withdrawn";
        enrolled_at: string; ended_at: string | null; created_at: string; updated_at: string;
      }>;
      admission_applications: {
        Row: {
          id: string; school_id: string; academic_year_id: string; class_id: string; application_reference:string;
          pupil_name:string; guardian_name:string; guardian_contact:string; received_on:string; status:AdmissionStatus;
          student_id:string|null; enrollment_id:string|null; created_at:string; updated_at:string;
        };
        Insert: {school_id:string; academic_year_id:string; class_id:string; application_reference:string; pupil_name:string; guardian_name:string; guardian_contact?:string; received_on?:string; status?:Exclude<AdmissionStatus,"enrolled">};
        Update: {class_id?:string; pupil_name?:string; guardian_name?:string; guardian_contact?:string; received_on?:string; status?:Exclude<AdmissionStatus,"enrolled">;updated_at?:string};
        Relationships:[];
      };
      enrollment_notifications: ReadTable<{id:string;school_id:string;enrollment_id:string;class_id:string;staff_id:string;created_at:string;read_at:string|null}>;
      fee_charges:ReadTable<FeeCharge>;
      fee_payments:ReadTable<FeePayment>;
      transport_routes:ReadTable<TransportRoute>;
      transport_assignments:ReadTable<TransportAssignment>;
      transport_boarding:ReadTable<TransportBoarding>;
      assessment_results:ReadTable<AssessmentResult>;
      school_timetable_periods: ReadTable<TimetablePeriod>;
      pupil_attendance: ReadTable<{school_id:string;enrollment_id:string;attendance_date:string;status:AttendanceStatus;recorded_by:string;updated_at:string}>;
    };
    Views: Record<string, never>;
    Functions: {
      create_fee_charge:{Args:{p_school_id:string;p_enrollment_id:string;p_label:string;p_due_date:string;p_amount_paise:number};Returns:string};
      record_fee_payment:{Args:{p_school_id:string;p_charge_id:string;p_amount_paise:number;p_paid_on:string;p_method:string;p_reference:string;p_request_id:string};Returns:string};
      save_transport_route:{Args:{p_school_id:string;p_name:string;p_vehicle:string;p_driver_name:string;p_driver_phone:string;p_trip_status:string;p_notice:string;p_id?:string;p_expected_updated_at?:string};Returns:string};
      assign_transport:{Args:{p_school_id:string;p_enrollment_id:string;p_route_id:string;p_stop_name:string;p_pickup_time:string|null;p_dropoff_time:string|null};Returns:boolean};
      record_transport_boarding:{Args:{p_school_id:string;p_enrollment_id:string;p_status:string};Returns:boolean};
      save_assessment_result:{Args:{p_school_id:string;p_enrollment_id:string;p_subject:string;p_assessment:string;p_date:string;p_score:number;p_max_score:number};Returns:string};
      get_my_child_fees:{Args:{p_enrollment_id:string};Returns:FamilyFee[]};
      get_my_child_transport:{Args:{p_enrollment_id:string};Returns:FamilyTransport[]};
      get_my_child_progress:{Args:{p_enrollment_id:string};Returns:FamilyAssessment[]};
      save_timetable_period: {Args:{p_school_id:string;p_year_id:string;p_class_id:string;p_teacher_id:string;p_day:number;p_start:number;p_end:number;p_subject:string;p_title:string;p_room:string;p_description:string;p_id?:string;p_expected_updated_at?:string};Returns:string};
      remove_timetable_period: {Args:{p_school_id:string;p_id:string;p_expected_updated_at:string};Returns:boolean};
      get_my_family_children:{Args:Record<string,never>;Returns:FamilyChild[]};
      get_my_child_attendance:{Args:{p_enrollment_id:string};Returns:{attendance_date:string;status:AttendanceStatus}[]};
      current_active_family_id:{Args:Record<string,never>;Returns:string|null};
      confirm_admission: {Args:{p_school_id:string;p_application_id:string;p_admission_code:string;p_roll_number:string};Returns:string};
      mark_enrollment_notification_read: {Args:{p_notification_id:string};Returns:boolean};
      record_pupil_attendance: {Args:{p_school_id:string;p_enrollment_id:string;p_status:AttendanceStatus};Returns:boolean};
      has_admin_mfa: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      current_user_school_id: {
        Args: Record<string, never>;
        Returns: string | null;
      };
      current_user_role: {
        Args: Record<string, never>;
        Returns: string | null;
      };
      is_school_admin: {
        Args: { p_school_id: string };
        Returns: boolean;
      };
      is_assigned_teacher: {
        Args: { p_school_id: string; p_class_id: string };
        Returns: boolean;
      };
      is_teacher_for_student: {
        Args: { p_school_id: string; p_student_id: string };
        Returns: boolean;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
