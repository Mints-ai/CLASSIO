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
export type MessageContact={enrollment_id:string;family_id:string;teacher_id:string;school_id:string;pupil_name:string;family_name:string;class_name:string};
export type FamilyTeacherContact={teacher_id:string;teacher_name:string;school_id:string;family_id:string};
export type Conversation={id:string;school_id:string;enrollment_id:string;pupil_name:string;counterpart:string;last_message_at:string};
export type FamilyMessage={delivered_at:string|null;id:string;school_id:string;thread_id:string;sender_user_id:string;sender_role:"teacher"|"family";body:string;request_id:string;created_at:string};
export type LearningKind="notice"|"homework"|"event"|"activity"|"lesson_recap"|"material";
export type LearningStatus="draft"|"pending_approval"|"approved"|"changes_requested"|"archived";
export type LearningPost={id:string;school_id:string;academic_year_id:string;class_id:string|null;author_staff_id:string;kind:LearningKind;title:string;body:string;due_date:string|null;event_location:string;status:LearningStatus;review_note:string;replaces_post_id?:string|null;approved_by:string|null;approved_at:string|null;created_at:string;updated_at:string};
export type FamilyLearningPost=Pick<LearningPost,"id"|"school_id"|"kind"|"title"|"body"|"due_date"|"event_location"|"created_at">&{response:string|null};
export type LearningAttachment={id:string;object_path:string;filename:string;mime_type:string;size_bytes:number;status:"ready"|"pending"};
export type SchoolFamilyLink={family_id:string;family_name:string;family_status:string;link_id:string;student_id:string;pupil_name:string;link_status:string;invitation_id:string|null;invitation_status:string|null;expires_at:string|null};
export type FamilyChild={student_id:string;enrollment_id:string;school_id:string;academic_year_id:string;class_id:string;class_name:string;pupil_name:string;roll_number:string};
export type TimetablePeriod = {id:string;school_id:string;academic_year_id:string;class_id:string;teacher_id:string;day_of_week:number;start_minute:number;end_minute:number;subject:string;title:string;room:string;description:string;updated_at:string};
export type AttendanceStatus = "present" | "absent" | "not_marked";
export type EnrollmentStatus = "active" | "transferred" | "promoted" | "completed" | "withdrawn";
export type FamilyStatus = "pending" | "active" | "suspended" | "archived";
export type FamilyStudentLinkStatus = "pending" | "verified" | "revoked";
export type EnrollmentTransition = {
  id: string;
  transition_type: "transfer" | "promotion" | "completion";
  student_id: string;
  from_enrollment_id: string;
  to_enrollment_id: string | null;
  from_academic_year_id: string;
  to_academic_year_id: string | null;
  from_class_id: string;
  to_class_id: string | null;
  effective_date: string;
  new_roll_number: string;
  reason: string;
  created_at: string;
};
export type FamilyEnrollmentHistory = {
  enrollment_id: string;
  student_id: string;
  school_id: string;
  academic_year_id: string;
  academic_year_name: string;
  is_current_year: boolean;
  class_id: string;
  class_name: string;
  roll_number: string;
  status: EnrollmentStatus;
  enrolled_at: string;
  ended_at: string | null;
  pupil_name: string;
};
export type StaffProvisionResult = {
  staff_id: string;
  user_id: string | null;
  staff_role: StaffRole;
  full_name: string;
  email: string;
  title: string;
  is_active: boolean;
  linked: boolean;
};
export type StaffInvitationStatus = "pending" | "accepted" | "revoked" | "expired";
export type StaffInvitation = {
  id: string;
  school_id: string;
  staff_id: string;
  staff_role: StaffRole;
  recipient_email: string;
  status: StaffInvitationStatus;
  expires_at: string;
  created_at: string;
};
export type AttendanceCorrection = {
  id: string;
  enrollment_id: string;
  pupil_name: string;
  previous_status: AttendanceStatus | null;
  new_status: AttendanceStatus;
  reason: string;
  changed_by_name: string;
  register_version: number;
  created_at: string;
};
export type AttendanceDraft = {
  marks: { enrollment_id: string; status: AttendanceStatus }[];
  base_version: number;
  conflict?: boolean;
  updated_at: string;
};
export type ClassAttendanceState = {
  version: number;
  last_saved_at: string | null;
  conflict?: boolean;
  draft: AttendanceDraft | null;
  marks: Record<string, AttendanceStatus>;
  corrections: AttendanceCorrection[];
};
export type LearningPostRevision = {
  id: string;
  school_id: string;
  post_id: string;
  revision_number: number;
  kind: LearningKind;
  title: string;
  body: string;
  due_date: string | null;
  event_location: string;
  status: LearningStatus;
  edited_by: string;
  created_at: string;
};
export type LearningPostReview = {
  id: string;
  school_id: string;
  post_id: string;
  revision_number: number;
  from_status: LearningStatus;
  to_status: LearningStatus;
  decision: "submitted" | "approved" | "changes_requested" | "archived";
  review_note: string;
  decided_by: string;
  created_at: string;
};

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
        class_id: string; roll_number: string; status: EnrollmentStatus;
        enrolled_at: string; ended_at: string | null; created_at: string; updated_at: string;
      }>;
      enrollment_transitions: ReadTable<EnrollmentTransition & {
        school_id: string; request_id: string; performed_by: string;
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
      family_teacher_messages:ReadTable<FamilyMessage>;
      school_learning_posts:ReadTable<LearningPost>;
      learning_post_revisions:ReadTable<LearningPostRevision>;
      learning_post_reviews:ReadTable<LearningPostReview>;
      staff_invitations:ReadTable<StaffInvitation>;
      family_learning_responses:ReadTable<{school_id:string;post_id:string;enrollment_id:string;family_id:string;response:string;updated_at:string}>;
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
      check_family_invitation:{Args:{p_email:string;p_token:string};Returns:boolean};
      issue_family_invitation:{Args:{p_school_id:string;p_enrollment_id:string;p_family_name:string;p_email:string;p_token_hash:string};Returns:string};
      reissue_family_invitation:{Args:{p_school_id:string;p_link_id:string;p_token_hash:string;p_email:string};Returns:string};
      list_school_family_links:{Args:{p_school_id:string};Returns:SchoolFamilyLink[]};
      add_school_family_child:{Args:{p_school_id:string;p_family_id:string;p_enrollment_id:string};Returns:string};
      redeem_family_invitation:{Args:{p_token:string};Returns:{status:string}};
      admin_verify_family_student_link:{Args:{p_link_id:string};Returns:undefined};
      admin_revoke_family_student_link:{Args:{p_link_id:string;p_reason:string};Returns:undefined};
      admin_revoke_family_invitation:{Args:{p_invitation_id:string};Returns:undefined};
      admin_set_family_status:{Args:{p_family_id:string;p_status:string};Returns:undefined};
      get_admin_student_guardian_links:{Args:{p_school_id:string;p_student_id?:string|null};Returns:{id:string;school_id:string;student_id:string;family_id:string;guardian_id:string;contact_role:string;notes:string;created_at:string}[]};
      get_family_message_contacts:{Args:{p_enrollment_id:string};Returns:FamilyTeacherContact[]};
      get_teacher_message_contacts:{Args:Record<string,never>;Returns:MessageContact[]};
      open_family_teacher_thread:{Args:{p_school_id:string;p_enrollment_id:string;p_family_id:string;p_teacher_id:string};Returns:string};
      list_my_conversations:{Args:Record<string,never>;Returns:Conversation[]};
      acknowledge_family_messages:{Args:{p_school_id:string;p_thread_id:string;p_message_ids:string[]};Returns:number};
      send_family_teacher_message:{Args:{p_school_id:string;p_thread_id:string;p_body:string;p_request_id:string};Returns:string};
      save_learning_post:{Args:{p_school_id:string;p_year_id:string;p_class_id:string|null;p_kind:LearningKind;p_title:string;p_body:string;p_due_date:string|null;p_location:string;p_id?:string;p_expected_updated_at?:string};Returns:string};
      save_learning_post_idempotent:{Args:{p_school_id:string;p_year_id:string;p_class_id:string|null;p_kind:LearningKind;p_title:string;p_body:string;p_due_date:string|null;p_location:string;p_request_id:string;p_id?:string;p_expected_updated_at?:string;p_replaces_post_id?:string|null};Returns:string};
      transition_learning_post:{Args:{p_school_id:string;p_post_id:string;p_status:LearningStatus;p_note:string;p_expected_updated_at:string};Returns:boolean};
      get_my_child_learning_posts:{Args:{p_enrollment_id:string};Returns:FamilyLearningPost[]};
      set_family_learning_response:{Args:{p_post_id:string;p_enrollment_id:string;p_response:string};Returns:boolean};
      register_learning_attachment:{Args:{p_school_id:string;p_post_id:string;p_filename:string;p_mime:string;p_size:number};Returns:{id:string;object_path:string}[]};
      finalize_learning_attachment:{Args:{p_attachment_id:string};Returns:boolean};
      cancel_learning_attachment:{Args:{p_attachment_id:string};Returns:boolean};
      get_learning_attachments:{Args:{p_school_id:string;p_post_id:string};Returns:LearningAttachment[]};
      create_fee_charge:{Args:{p_school_id:string;p_enrollment_id:string;p_label:string;p_due_date:string;p_amount_paise:number};Returns:string};
      create_fee_charge_idempotent:{Args:{p_school_id:string;p_enrollment_id:string;p_label:string;p_due_date:string;p_amount_paise:number;p_request_id:string};Returns:string};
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
      get_my_family_enrollment_history:{Args:Record<string,never>;Returns:FamilyEnrollmentHistory[]};
      admin_provision_staff:{Args:{p_school_id:string;p_email:string;p_full_name:string;p_staff_role:StaffRole;p_title?:string;p_user_id?:string|null};Returns:StaffProvisionResult[]};
      admin_set_staff_active:{Args:{p_school_id:string;p_staff_id:string;p_is_active:boolean};Returns:boolean};
      admin_assign_teacher_class:{Args:{p_school_id:string;p_academic_year_id:string;p_class_id:string;p_staff_id:string;p_is_primary?:boolean};Returns:string};
      admin_remove_teacher_class:{Args:{p_school_id:string;p_academic_year_id:string;p_class_id:string;p_staff_id:string};Returns:boolean};
      admin_create_academic_year:{Args:{p_school_id:string;p_name:string;p_start_date:string;p_end_date:string;p_make_current?:boolean};Returns:string};
      admin_set_current_academic_year:{Args:{p_school_id:string;p_academic_year_id:string};Returns:boolean};
      admin_create_class:{Args:{p_school_id:string;p_academic_year_id:string;p_grade_code:string;p_name:string;p_subject_focus?:string};Returns:string};
      admin_transfer_enrollment:{Args:{p_school_id:string;p_from_enrollment_id:string;p_to_class_id:string;p_new_roll_number:string;p_effective_date:string;p_request_id:string;p_reason?:string;p_carry_transport?:boolean};Returns:string};
      admin_promote_enrollment:{Args:{p_school_id:string;p_from_enrollment_id:string;p_to_academic_year_id:string;p_to_class_id:string;p_new_roll_number:string;p_effective_date:string;p_request_id:string;p_reason?:string};Returns:string};
      admin_complete_enrollment:{Args:{p_school_id:string;p_from_enrollment_id:string;p_effective_date:string;p_mark_graduated?:boolean;p_request_id?:string;p_reason?:string};Returns:boolean};
      admin_issue_staff_invitation:{Args:{p_school_id:string;p_staff_id:string;p_token_hash:string;p_expires_hours?:number};Returns:string};
      admin_revoke_staff_invitation:{Args:{p_school_id:string;p_invitation_id:string};Returns:boolean};
      check_staff_invitation:{Args:{p_email:string;p_token:string};Returns:boolean};
      check_staff_invitation_confirmation:{Args:{p_token:string;p_proof:string;p_type:string};Returns:boolean};
      staff_invitation_activation_state:{Args:{p_token:string};Returns:"password_required"|"ready"|null};
      redeem_staff_invitation:{Args:{p_token:string};Returns:{school_id:string;staff_id:string;staff_role:StaffRole;status:string}};
      save_class_attendance_draft:{Args:{p_school_id:string;p_class_id:string;p_attendance_date:string;p_base_version:number;p_marks:{enrollment_id:string;status:AttendanceStatus}[];p_reconcile?:boolean};Returns:string};
      discard_class_attendance_draft:{Args:{p_school_id:string;p_class_id:string;p_attendance_date:string};Returns:boolean};
      save_class_attendance_register:{Args:{p_school_id:string;p_class_id:string;p_attendance_date:string;p_expected_version:number;p_entries:{enrollment_id:string;status:AttendanceStatus}[];p_request_id:string;p_reason?:string};Returns:{version:number;saved_count:number;correction_count:number;idempotent:boolean}};
      get_class_attendance_state:{Args:{p_school_id:string;p_class_id:string;p_attendance_date:string};Returns:ClassAttendanceState};
      get_my_child_attendance:{Args:{p_enrollment_id:string};Returns:{attendance_date:string;status:AttendanceStatus}[]};
      current_active_family_id:{Args:Record<string,never>;Returns:string|null};
      is_staff_only_pilot_mode:{Args:Record<string,never>;Returns:boolean};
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
