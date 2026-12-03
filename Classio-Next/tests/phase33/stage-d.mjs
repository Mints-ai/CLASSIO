const assignmentId = "2f6c0722-667d-41c4-9f77-21572dc74026";
const pupilId = "51111111-0000-0000-0000-000000000001";
const t08Sunrise = "22a0eb39-446b-443f-8334-1c0fd706317d";
const t08Oakridge = "b3f5fcab-a365-44e0-9d19-6430b87cab06";

async function count(client, table, id, status) {
  let query = client.from(table).select("id", { head: true, count: "exact" }).eq("id", id);
  if (status !== undefined) query = query.eq("status", status);
  return query;
}

function observe(report, id, result, actual, expected) {
  const outcome = result.status === 200 && !result.error && actual !== undefined && actual !== null
    ? (actual === expected ? "PASS" : "FAIL")
    : "INCONCLUSIVE";
  return report(id, outcome, result.status, result.error?.code, result.count);
}

export async function runLifecycle(client, role, fixtures, actor, change, prompt, report) {
  const teacher = role === "teacher";
  const schoolId = actor.school_id;
  const assignment = fixtures.assignments.find((row) => row.id === assignmentId && row.school_id === schoolId &&
    !row.is_primary && (!teacher || row.staff_id === actor.id));
  const enrollment = assignment && fixtures.enrollments.find((row) => row.school_id === schoolId &&
    row.class_id === assignment.class_id && row.academic_year_id === assignment.academic_year_id &&
    row.student_id === pupilId && row.current_candidate && row.teacher_assigned);
  const family = fixtures.families.find((row) => row.school_id === schoolId && row.status === "active");
  if (!enrollment || (!teacher && !family)) {
    report("D.fixtures", "INCONCLUSIVE", undefined, "fixture_missing");
    return;
  }
  const original = await client.auth.getSession();
  const accessToken = original.data.session?.access_token;
  const year = assignment.academic_year_id;
  const assignmentArgs = { p_school_id: schoolId, p_class_id: assignment.class_id };
  const pupilArgs = { p_school_id: schoolId, p_student_id: pupilId };

  async function check(phase, denied) {
    const session = await client.auth.getSession();
    const user = await client.auth.getUser();
    if (!accessToken || session.error || session.data.session?.access_token !== accessToken ||
        user.error || user.data.user?.id !== actor.user_id) {
      report(`D.${phase}.held_session`, "INCONCLUSIVE", user.error?.status, "session_changed_or_expired");
      return false;
    }
    const operational = denied ? 0 : 1;
    const metadata = denied && change !== "staff" ? 0 : 1;
    const reads = [
      ["own_profile", "user_profiles", actor.user_id, 1, denied && change === "profile" ? "disabled" : "active"],
      ["own_staff", "school_staff", actor.id, metadata],
      ["school", "schools", schoolId, metadata],
      ["year", "academic_years", year, metadata],
      ["class", "classes", assignment.class_id, operational],
      ["assignment", "teacher_class_assignments", assignment.id, operational],
      ["enrollment", "student_enrollments", enrollment.id, operational],
      ["student", "students", pupilId, operational],
    ];
    if (!teacher) reads.push(["family", "families", family.id, operational]);
    const checks = await Promise.all(reads.map(async ([label, table, id, expected, status]) => {
      const result = await count(client, table, id, status);
      return observe(report, `D.${phase}.${label}`, result, result.count, expected);
    }));
    const helpers = teacher
      ? [["is_assigned_teacher", assignmentArgs], ["is_teacher_for_student", pupilArgs]]
      : [["is_school_admin", { p_school_id: schoolId }]];
    for (const [name, args] of helpers) {
      const result = await client.rpc(name, args, { get: true });
      checks.push(observe(report, `D.${phase}.${name}`, result, result.data, !denied));
    }
    const endSession = await client.auth.getSession();
    if (endSession.error || endSession.data.session?.access_token !== accessToken) {
      report(`D.${phase}.held_session`, "INCONCLUSIVE", undefined, "session_changed_or_expired");
      return false;
    }
    report(`D.${phase}.held_session`, "PASS");
    return checks.every(Boolean);
  }

  if (!await check("baseline", false)) return;
  if (await prompt("After the browser baseline and SQL apply, type APPLIED: ") !== "APPLIED") {
    report("D.apply_confirmation", "INCONCLUSIVE", undefined, "restore_if_applied");
    return;
  }
  try {
    await check("denied", true);
  } finally {
    const confirmation = await prompt("After the browser denial check and SQL restore, type RESTORED: ");
    if (confirmation === "RESTORED") {
      await check("restored", false);
    } else {
      report("D.restore_confirmation", "INCONCLUSIVE", undefined, "restoration_unverified");
    }
  }
}

export async function runT08(client, role, schoolId, prompt, report) {
  if (schoolId !== "aaaaaaaa-0000-0000-0000-000000000001" ||
      await prompt("After reviewing both disposable fixtures and approval, type T08: ") !== "T08") {
    report("T08.setup", "INCONCLUSIVE", undefined, "approval_or_fixture_missing");
    return;
  }
  const admin = role === "admin-aal2";
  const gate = await client.rpc("is_school_admin", { p_school_id: schoolId }, { get: true });
  if (!observe(report, "T08.own_school_gate", gate, gate.data, admin)) return;
  if (admin) {
    const row = await count(client, "families", t08Sunrise, "pending");
    if (!observe(report, "T08.sunrise_pending_before", row, row.count, 1)) return;
  }

  const probes = admin
    ? [["T08.own_lifecycle_guard", t08Sunrise, "P0005", 500], ["T08.foreign_admin", t08Oakridge, "42501", 403]]
    : [[`T08.${role}`, t08Sunrise, "42501", 403]];
  for (const [label, familyId, expectedCode, expectedStatus] of probes) {
    const result = await client.rpc("admin_set_family_status", { p_family_id: familyId, p_status: "active" });
    const code = result.error?.code;
    const outcome = code === expectedCode && result.status === expectedStatus ? "PASS"
      : code === "P0002" || result.status === 401 || result.status === 0 || result.status >= 500
        ? "INCONCLUSIVE" : "FAIL";
    report(label, outcome, result.status, code);
  }
  if (admin) {
    const row = await count(client, "families", t08Sunrise, "pending");
    observe(report, "T08.sunrise_pending_after", row, row.count, 1);
  }
}
