import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import type { StaffAuthResolution } from "../auth/server-auth";
import { getSupabasePublicConfig } from "../supabase/config";
import {
  authorizeAdminJsonPost,
  jsonNoStore,
  mapPostgresError,
  UUID_RE,
  type AdminRpcClient,
} from "./admin-route-guard";

export type AuthAdminBridge = {
  createOrInviteStaffUser: (input: {
    email: string;
    fullName: string;
    temporaryPassword?: string;
  }) => Promise<{ userId: string | null; mode: "created" | "invited" | "existing_or_unlinked" }>;
};

function createDefaultAuthAdminBridge(): AuthAdminBridge | null {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!serviceRoleKey) return null;
  const { url } = getSupabasePublicConfig();
  const adminClient = createSupabaseJsClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return {
    async createOrInviteStaffUser({ email, fullName, temporaryPassword }) {
      if (temporaryPassword) {
        const { data, error } = await adminClient.auth.admin.createUser({
          email,
          password: temporaryPassword,
          email_confirm: true,
          user_metadata: { full_name: fullName },
        });
        if (!error && data.user?.id) {
          return { userId: data.user.id, mode: "created" };
        }
        const msg = (error?.message ?? "").toLowerCase();
        if (msg.includes("already") || msg.includes("exists") || msg.includes("registered")) {
          return { userId: null, mode: "existing_or_unlinked" };
        }
        throw new Error(error?.message || "Failed to provision Auth user.");
      }

      const { data, error } = await adminClient.auth.admin.inviteUserByEmail(email, {
        data: { full_name: fullName },
      });
      if (!error && data.user?.id) {
        return { userId: data.user.id, mode: "invited" };
      }
      const msg = (error?.message ?? "").toLowerCase();
      if (msg.includes("already") || msg.includes("exists") || msg.includes("registered")) {
        return { userId: null, mode: "existing_or_unlinked" };
      }
      throw new Error(error?.message || "Failed to invite Auth user.");
    },
  };
}

export type AdminStaffHandlerDeps = {
  createClient?: () => Promise<AdminRpcClient>;
  resolveStaff?: (client: AdminRpcClient) => Promise<StaffAuthResolution>;
  checkOrigin?: (req: NextRequest) => boolean;
  getMode?: () => "demo" | "supabase";
  getAuthAdminBridge?: () => AuthAdminBridge | null;
};

export async function handleAdminStaffPost(request: NextRequest, deps?: AdminStaffHandlerDeps) {
  const guard = await authorizeAdminJsonPost(request, deps);
  if (!guard.ok) return guard.response;

  const { staff, supabase, body } = guard;
  const action = typeof body.action === "string" ? body.action.trim() : "";
  const schoolId = staff.schoolId;

  if (action === "provision") {
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
    const staffRole = typeof body.staffRole === "string" ? body.staffRole.trim() : "";
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const provisionAuth = body.provisionAuthAccount !== false;
    const temporaryPassword = typeof body.temporaryPassword === "string" ? body.temporaryPassword : "";

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return jsonNoStore({ error: "Enter a valid staff email address." }, 400);
    }
    if (!fullName || fullName.length > 150) {
      return jsonNoStore({ error: "Enter a valid full name." }, 400);
    }
    if (staffRole !== "teacher" && staffRole !== "school_admin") {
      return jsonNoStore({ error: "Invalid staff role." }, 400);
    }
    if (title.length > 150) {
      return jsonNoStore({ error: "Title must be 150 characters or fewer." }, 400);
    }
    if (temporaryPassword && temporaryPassword.length < 8) {
      return jsonNoStore({ error: "Temporary password must be at least 8 characters." }, 400);
    }

    const bridge = deps?.getAuthAdminBridge ? deps.getAuthAdminBridge() : createDefaultAuthAdminBridge();
    let createdUserId: string | null = null;
    let authStatus: "created" | "invited" | "existing_or_unlinked" | "db_link_only" = "db_link_only";

    if (provisionAuth && bridge) {
      try {
        const res = await bridge.createOrInviteStaffUser({
          email,
          fullName,
          ...(temporaryPassword ? { temporaryPassword } : {}),
        });
        createdUserId = res.userId;
        authStatus = res.mode;
      } catch {
        return jsonNoStore({ error: "Could not provision Supabase Auth account for this email." }, 502);
      }
    }

    const { data, error } = await supabase.rpc("admin_provision_staff", {
      p_school_id: schoolId,
      p_email: email,
      p_full_name: fullName,
      p_staff_role: staffRole,
      p_title: title,
      p_user_id: createdUserId,
    });

    if (error) {
      const mapped = mapPostgresError(error, "Could not provision staff account.");
      return jsonNoStore({ error: mapped.error }, mapped.status);
    }

    const rows = Array.isArray(data) ? data : data ? [data] : [];
    const row = rows[0] ?? null;
    if (!row) {
      return jsonNoStore({ error: "Staff provisioning returned no record." }, 500);
    }

    return jsonNoStore({
      ok: true,
      staff: row,
      authStatus,
      authAdminConfigured: Boolean(bridge),
    });
  }

  if (action === "set_active") {
    const staffId = typeof body.staffId === "string" ? body.staffId.trim() : "";
    const isActive = body.isActive;
    if (!UUID_RE.test(staffId) || typeof isActive !== "boolean") {
      return jsonNoStore({ error: "Valid staffId and boolean isActive are required." }, 400);
    }

    const { data, error } = await supabase.rpc("admin_set_staff_active", {
      p_school_id: schoolId,
      p_staff_id: staffId,
      p_is_active: isActive,
    });

    if (error || data !== true) {
      const mapped = mapPostgresError(error, "Could not update staff status.");
      return jsonNoStore({ error: mapped.error }, mapped.status);
    }

    return jsonNoStore({ ok: true, staffId, isActive });
  }

  if (action === "assign_class") {
    const academicYearId = typeof body.academicYearId === "string" ? body.academicYearId.trim() : "";
    const classId = typeof body.classId === "string" ? body.classId.trim() : "";
    const staffId = typeof body.staffId === "string" ? body.staffId.trim() : "";
    const isPrimary = Boolean(body.isPrimary);

    if (!UUID_RE.test(academicYearId) || !UUID_RE.test(classId) || !UUID_RE.test(staffId)) {
      return jsonNoStore({ error: "Valid academicYearId, classId, and staffId are required." }, 400);
    }

    const { data, error } = await supabase.rpc("admin_assign_teacher_class", {
      p_school_id: schoolId,
      p_academic_year_id: academicYearId,
      p_class_id: classId,
      p_staff_id: staffId,
      p_is_primary: isPrimary,
    });

    if (error || !data) {
      const mapped = mapPostgresError(error, "Could not assign teacher to class.");
      return jsonNoStore({ error: mapped.error }, mapped.status);
    }

    return jsonNoStore({ ok: true, assignmentId: data });
  }

  if (action === "remove_assignment") {
    const academicYearId = typeof body.academicYearId === "string" ? body.academicYearId.trim() : "";
    const classId = typeof body.classId === "string" ? body.classId.trim() : "";
    const staffId = typeof body.staffId === "string" ? body.staffId.trim() : "";

    if (!UUID_RE.test(academicYearId) || !UUID_RE.test(classId) || !UUID_RE.test(staffId)) {
      return jsonNoStore({ error: "Valid academicYearId, classId, and staffId are required." }, 400);
    }

    const { data, error } = await supabase.rpc("admin_remove_teacher_class", {
      p_school_id: schoolId,
      p_academic_year_id: academicYearId,
      p_class_id: classId,
      p_staff_id: staffId,
    });

    if (error) {
      const mapped = mapPostgresError(error, "Could not remove teacher assignment.");
      return jsonNoStore({ error: mapped.error }, mapped.status);
    }

    return jsonNoStore({ ok: true, removed: Boolean(data) });
  }

  if (action === "issue_staff_invite") {
    const staffId = typeof body.staffId === "string" ? body.staffId.trim() : "";
    const tokenHash = typeof body.tokenHash === "string" ? body.tokenHash.trim().toLowerCase() : "";
    const expiresHours = typeof body.expiresHours === "number" ? Math.trunc(body.expiresHours) : 72;

    if (!UUID_RE.test(staffId) || !/^[0-9a-f]{64}$/.test(tokenHash) || expiresHours < 1 || expiresHours > 336) {
      return jsonNoStore({ error: "Valid staffId, SHA-256 tokenHash, and expiry are required." }, 400);
    }

    const { data, error } = await supabase.rpc("admin_issue_staff_invitation", {
      p_school_id: schoolId,
      p_staff_id: staffId,
      p_token_hash: tokenHash,
      p_expires_hours: expiresHours,
    });

    if (error || !data) {
      const mapped = mapPostgresError(error, "Could not issue verified staff invitation.");
      return jsonNoStore({ error: mapped.error }, mapped.status);
    }

    return jsonNoStore({ ok: true, invitationId: data });
  }

  if (action === "revoke_staff_invite") {
    const invitationId = typeof body.invitationId === "string" ? body.invitationId.trim() : "";
    if (!UUID_RE.test(invitationId)) {
      return jsonNoStore({ error: "Valid invitationId is required." }, 400);
    }

    const { data, error } = await supabase.rpc("admin_revoke_staff_invitation", {
      p_school_id: schoolId,
      p_invitation_id: invitationId,
    });

    if (error) {
      const mapped = mapPostgresError(error, "Could not revoke staff invitation.");
      return jsonNoStore({ error: mapped.error }, mapped.status);
    }

    return jsonNoStore({ ok: true, revoked: Boolean(data) });
  }

  return jsonNoStore({ error: "Unsupported staff action." }, 400);
}
