import type { NextRequest } from "next/server";
import type { createSupabaseServerClient } from "../supabase/server";
import {
  authorizeStaffRequest,
  DATE_RE,
  jsonNoStore,
  mapPostgresError,
  UUID_RE,
  verifySchoolClassAuthorization,
  type StaffGuardDeps,
} from "./admin-route-guard";

const VALID_KINDS = new Set(["notice", "homework", "event", "activity", "lesson_recap", "material"]);

export type V1RecapsDeps = StaffGuardDeps & {
  verifyClass?: typeof verifySchoolClassAuthorization;
};

export async function handleV1RecapsGet(request: NextRequest, deps?: V1RecapsDeps) {
  const guard = await authorizeStaffRequest(request, { requireAdminAal2: false, parseBody: false }, deps);
  if (!guard.ok) return guard.response;

  const { staff, supabase } = guard;
  const db = supabase as unknown as Awaited<ReturnType<typeof createSupabaseServerClient>>;

  const { data: year, error: yearErr } = await db
    .from("academic_years")
    .select("id")
    .eq("school_id", staff.schoolId)
    .eq("is_current", true)
    .maybeSingle();

  if (yearErr) return jsonNoStore({ error: "Could not read academic year." }, 503);
  if (!year) return jsonNoStore({ ok: true, posts: [], revisions: [], reviews: [], responses: [] });

  const postsRes = await db
    .from("school_learning_posts")
    .select("*")
    .eq("school_id", staff.schoolId)
    .eq("academic_year_id", year.id)
    .order("created_at", { ascending: false })
    .limit(500);

  if (postsRes.error) {
    return jsonNoStore({ error: "Could not read learning posts and recaps." }, 503);
  }

  const [revisionsRes, reviewsRes] = await Promise.all([
    db
      .from("learning_post_revisions")
      .select("*")
      .eq("school_id", staff.schoolId)
      .order("revision_number", { ascending: false })
      .limit(1000),
    db
      .from("learning_post_reviews")
      .select("*")
      .eq("school_id", staff.schoolId)
      .order("created_at", { ascending: false })
      .limit(1000),
  ]);

  return jsonNoStore({
    ok: true,
    posts: postsRes.data ?? [],
    responses: [],
    revisions: revisionsRes.error ? [] : revisionsRes.data ?? [],
    reviews: reviewsRes.error ? [] : reviewsRes.data ?? [],
  });
}

export async function handleV1RecapsPost(request: NextRequest, deps?: V1RecapsDeps) {
  const guard = await authorizeStaffRequest(request, { requireAdminAal2: false, parseBody: true }, deps);
  if (!guard.ok) return guard.response;

  const { staff, supabase, body } = guard;
  const action = typeof body.action === "string" ? body.action.trim() : "";

  if (action === "save_draft") {
    const yearId = typeof body.yearId === "string" ? body.yearId.trim() : "";
    const classId = typeof body.classId === "string" && body.classId.trim() ? body.classId.trim() : null;
    const kind = typeof body.kind === "string" ? body.kind.trim() : "";
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const content = typeof body.body === "string" ? body.body : "";
    const dueDate = typeof body.dueDate === "string" && body.dueDate.trim() ? body.dueDate.trim() : null;
    const location = typeof body.location === "string" ? body.location.trim() : "";
    const requestId = typeof body.requestId === "string" ? body.requestId.trim() : "";
    const postId = typeof body.postId === "string" && body.postId.trim() ? body.postId.trim() : null;
    const replacesPostId =
      typeof body.replacesPostId === "string" && body.replacesPostId.trim() ? body.replacesPostId.trim() : null;
    const expectedUpdatedAt =
      typeof body.expectedUpdatedAt === "string" && body.expectedUpdatedAt.trim() ? body.expectedUpdatedAt.trim() : null;

    if (
      !UUID_RE.test(yearId) ||
      (classId !== null && !UUID_RE.test(classId)) ||
      !VALID_KINDS.has(kind) ||
      !title ||
      title.length > 150 ||
      content.length > 12000 ||
      location.length > 200 ||
      (dueDate !== null && !DATE_RE.test(dueDate)) ||
      !UUID_RE.test(requestId) ||
      (postId !== null && (!UUID_RE.test(postId) || !expectedUpdatedAt)) ||
      (replacesPostId !== null && !UUID_RE.test(replacesPostId))
    ) {
      return jsonNoStore({ error: "Invalid recap or learning post details." }, 400);
    }

    if (staff.role === "teacher") {
      if (!classId) {
        return jsonNoStore({ error: "Teachers must target an assigned class." }, 403);
      }
      const classAuth = deps?.verifyClass
        ? await deps.verifyClass(supabase, staff, classId)
        : await verifySchoolClassAuthorization(supabase, staff, classId);
      if (!classAuth.ok) {
        return jsonNoStore({ error: classAuth.error }, classAuth.status);
      }
    } else if (classId) {
      const classAuth = deps?.verifyClass
        ? await deps.verifyClass(supabase, staff, classId)
        : await verifySchoolClassAuthorization(supabase, staff, classId);
      if (!classAuth.ok) {
        return jsonNoStore({ error: classAuth.error }, classAuth.status);
      }
    }

    const { data, error } = await supabase.rpc("save_learning_post_idempotent", {
      p_school_id: staff.schoolId,
      p_year_id: yearId,
      p_class_id: classId,
      p_kind: kind,
      p_title: title,
      p_body: content,
      p_due_date: dueDate,
      p_location: location,
      p_request_id: requestId,
      ...(postId ? { p_id: postId, p_expected_updated_at: expectedUpdatedAt } : {}),
      ...(replacesPostId ? { p_replaces_post_id: replacesPostId } : {}),
    });

    if (error || !data) {
      const mapped = mapPostgresError(error, "Could not save recap draft.");
      return jsonNoStore({ error: mapped.error }, mapped.status);
    }

    return jsonNoStore({ ok: true, postId: data });
  }

  if (action === "submit" || action === "review" || action === "archive") {
    const postId = typeof body.postId === "string" ? body.postId.trim() : "";
    const expectedUpdatedAt = typeof body.expectedUpdatedAt === "string" ? body.expectedUpdatedAt.trim() : "";
    const note = typeof body.note === "string" ? body.note.trim() : "";

    if (!UUID_RE.test(postId) || !expectedUpdatedAt || note.length > 500) {
      return jsonNoStore({ error: "Valid postId and expectedUpdatedAt are required." }, 400);
    }

    let nextStatus: "pending_approval" | "approved" | "changes_requested" | "archived";
    if (action === "submit") {
      nextStatus = "pending_approval";
    } else if (action === "archive") {
      if (staff.role !== "school_admin" || staff.aal !== "aal2") {
        return jsonNoStore({ error: "Management MFA authorization is required to archive posts." }, 403);
      }
      nextStatus = "archived";
    } else {
      if (staff.role !== "school_admin" || staff.aal !== "aal2") {
        return jsonNoStore({ error: "Management MFA authorization is required to review posts." }, 403);
      }
      const decision = typeof body.decision === "string" ? body.decision.trim() : "";
      if (decision !== "approved" && decision !== "changes_requested") {
        return jsonNoStore({ error: "Decision must be approved or changes_requested." }, 400);
      }
      if (decision === "changes_requested" && !note) {
        return jsonNoStore({ error: "Review note is required when requesting changes." }, 400);
      }
      nextStatus = decision;
    }

    const { data, error } = await supabase.rpc("transition_learning_post", {
      p_school_id: staff.schoolId,
      p_post_id: postId,
      p_status: nextStatus,
      p_note: note,
      p_expected_updated_at: expectedUpdatedAt,
    });

    if (error || data !== true) {
      const mapped = mapPostgresError(error, "Could not update post review status.");
      return jsonNoStore({ error: mapped.error }, mapped.status);
    }

    return jsonNoStore({ ok: true, postId, status: nextStatus });
  }

  return jsonNoStore({ error: "Unsupported recap action." }, 400);
}
