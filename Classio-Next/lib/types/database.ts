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
export type FamilyStatus = "pending" | "active" | "suspended" | "archived";
export type FamilyStudentLinkStatus = "pending" | "verified" | "revoked";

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
    };
    Views: Record<string, never>;
    Functions: {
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
