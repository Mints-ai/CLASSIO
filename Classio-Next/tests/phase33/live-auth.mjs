import { readFile } from "node:fs/promises";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { pathToFileURL } from "node:url";
import { runLifecycle, runT08 } from "./stage-d.mjs";

const roles = ["admin-aal1", "admin-aal2", "teacher"];
const fixtureLists = ["schools", "staff", "classes", "students", "families", "years",
  "assignments", "enrollments", "invitations", "devices"];
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const hostedOrigin = /^https:\/\/[a-z0-9]+\.supabase\.co$/;

export function validateProject(expected, env) {
  const url = env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, "");
  const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (env.NEXT_PUBLIC_CLASSIO_AUTH_MODE?.trim() !== "supabase" ||
      !hostedOrigin.test(expected ?? "") || url !== expected ||
      !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key ?? "")) {
    return null;
  }
  return { url, key };
}

function masked(prompt) {
  const output = new Writable({ write(_chunk, _encoding, callback) { callback(); } });
  const input = createInterface({ input: process.stdin, output, terminal: true, historySize: 0 });
  process.stderr.write(prompt);
  return new Promise((resolve) => {
    input.once("SIGINT", () => input.close());
    input.once("close", () => resolve(null));
    input.question("", (answer) => {
      resolve(answer);
      input.close();
    });
  }).finally(() => process.stderr.write("\n"));
}

function safeCode(code) {
  return /^(?:[0-9A-Z]{5}|PGRST\d{3}|[a-z][a-z0-9_]{0,48})$/.test(code ?? "") ? code : "-";
}

function report(id, outcome, status, code, count) {
  console.log(`${id} ${outcome} HTTP=${Number.isInteger(status) ? status : "-"} CODE=${safeCode(code)} COUNT=${Number.isInteger(count) ? count : "-"}`);
  if (outcome !== "PASS") {
    process.exitCode = outcome === "FAIL" ? 1 : process.exitCode || 2;
  }
  return outcome === "PASS";
}

function outcome(status, error, matches) {
  if (status === 200 && !error) return matches ? "PASS" : "FAIL";
  if (status === 403 && error?.code === "42501") return "FAIL";
  return "INCONCLUSIVE";
}

export async function runChecks(client, role, fixtures, actor, writeResult = report) {
  const sunrise = fixtures.schools.find((s) => s.code === "SUNRISE-01");
  const oakridge = fixtures.schools.find((s) => s.code === "OAKRIDGE-02");
  const inSchool = (list, school) => school ? fixtures[list].filter((r) => r.school_id === school.id) : [];
  const first = (list, school) => inSchool(list, school)[0];
  const blocked = (id, code = "fixture_missing") => writeResult(id, "INCONCLUSIVE", undefined, code);
  const byId = (row) => row && { id: row.id };
  const rows = async (id, table, filters, expected) => {
    if (!filters || !Object.values(filters).every((value) => uuid.test(value ?? ""))) return blocked(id);
    let query = client.from(table).select("id", { head: true, count: "exact" });
    for (const [field, value] of Object.entries(filters)) query = query.eq(field, value);
    const { count, error, status } = await query;
    const result = !Number.isInteger(count) && status === 200 && !error
      ? "INCONCLUSIVE" : outcome(status, error, count === expected);
    return writeResult(id, result, status, error?.code, count);
  };
  const rpc = async (id, name, args, expected) => {
    if (!args || !Object.values(args).every((value) => uuid.test(value ?? ""))) return blocked(id);
    const countOnly = typeof expected === "number";
    const result = await client.rpc(name, args, countOnly ? { head: true, count: "exact" } : { get: true });
    const { data, count, error, status } = result;
    const check = countOnly && !Number.isInteger(count) && status === 200 && !error
      ? "INCONCLUSIVE" : outcome(status, error, (countOnly ? count : data) === expected);
    return writeResult(id, check, status, error?.code, count);
  };

  const schoolControl = await rows("CONTROL.school", "schools", byId(sunrise), 1);
  const staffControl = await rows("CONTROL.staff", "school_staff", byId(actor), 1);
  const profileControl = await rows("CONTROL.profile", "user_profiles", { id: actor.user_id }, 1);
  if (!(schoolControl && staffControl && profileControl)) {
    blocked("T01-T07.session", "positive_control_failed");
    return;
  }

  const adminAal2 = role === "admin-aal2";
  const teacher = role === "teacher";
  const adminControl = await rpc(adminAal2 ? "T01.admin" : teacher ? "T04.admin" : "T06.admin",
    "is_school_admin", { p_school_id: sunrise.id }, adminAal2);
  const aalControl = await rpc("CONTROL.admin_mfa_claim", "has_admin_mfa", {}, adminAal2);
  if (!(adminControl && aalControl)) {
    blocked("T01-T07.role", "positive_control_failed");
    return;
  }

  const tables = [
    ["schools", "schools"], ["school_staff", "staff"], ["classes", "classes"],
    ["students", "students"], ["families", "families"], ["academic_years", "years"],
    ["student_enrollments", "enrollments"], ["teacher_class_assignments", "assignments"],
  ];
  if (teacher || adminAal2) {
    const prefix = teacher ? "T03" : "T02";
    for (const [table, list] of tables) {
      const own = list === "schools" ? sunrise : first(list, sunrise);
      const foreign = list === "schools" ? oakridge : first(list, oakridge);
      if (adminAal2 && !await rows(`T01.${table}`, table, byId(own), 1)) {
        blocked(`${prefix}.${table}`, "positive_control_failed");
        continue;
      }
      await rows(`${prefix}.${table}.id`, table, byId(foreign), 0);
      if (table !== "schools") {
        await rows(`${prefix}.${table}.school`, table, foreign && { school_id: oakridge.id }, 0);
      }
    }
    await rpc(`${prefix}.admin`, "is_school_admin", oakridge && { p_school_id: oakridge.id }, false);

    const oakClass = first("classes", oakridge);
    const oakStudent = first("students", oakridge);
    if (teacher) {
      await rpc("T03.assigned.foreign", "is_assigned_teacher",
        oakClass && { p_school_id: oakridge.id, p_class_id: oakClass.id }, false);
      await rpc("T03.student.foreign", "is_teacher_for_student",
        oakStudent && { p_school_id: oakridge.id, p_student_id: oakStudent.id }, false);
    }
    await rpc("T07.class.mixed", "is_assigned_teacher",
      oakClass && { p_school_id: sunrise.id, p_class_id: oakClass.id }, false);
    await rpc("T07.student.mixed", "is_teacher_for_student",
      oakStudent && { p_school_id: sunrise.id, p_student_id: oakStudent.id }, false);
    await rpc("T07.contacts.mixed", "get_teacher_student_contacts",
      oakStudent && { p_school_id: sunrise.id, p_student_id: oakStudent.id }, 0);
    await rpc("T07.contacts.foreign", "get_teacher_student_contacts",
      oakStudent && { p_school_id: oakridge.id, p_student_id: oakStudent.id }, 0);
  }

  if (teacher) {
    const admin = inSchool("staff", sunrise).find((s) => s.dev_role === "admin");
    await rows("T04.other_staff", "school_staff", byId(admin), 0);
    await rows("T04.other_profile", "user_profiles", admin && { id: admin.user_id }, 0);
    for (const [table, list] of [
      ["families", "families"], ["family_invitations", "invitations"], ["family_devices", "devices"],
    ]) await rows(`T04.${table}`, table, byId(first(list, sunrise)), 0);

    const expectedAssignments = inSchool("assignments", sunrise).filter((a) => a.staff_id === actor.id);
    await rows("T05.assignment_count", "teacher_class_assignments",
      { staff_id: actor.id, school_id: sunrise.id }, expectedAssignments.length);
    const enrollments = inSchool("enrollments", sunrise);
    const candidates = enrollments.filter((e) => e.current_candidate);
    const assigned = candidates.find((e) => e.teacher_assigned);
    const unassigned = candidates.find((e) => !e.teacher_assigned && !enrollments.some(
      (other) => other.student_id === e.student_id && other.teacher_assigned && other.status === "active"));
    for (const [label, enrollment, expected] of [["assigned", assigned, 1], ["unassigned", unassigned, 0]]) {
      await rows(`T05.${label}.class`, "classes", enrollment && { id: enrollment.class_id }, expected);
      await rows(`T05.${label}.enrollment`, "student_enrollments", byId(enrollment), expected);
      await rows(`T05.${label}.student`, "students", enrollment && { id: enrollment.student_id }, expected);
      await rpc(`T05.${label}.assignment_helper`, "is_assigned_teacher",
        enrollment && { p_school_id: sunrise.id, p_class_id: enrollment.class_id }, expected === 1);
      await rpc(`T05.${label}.pupil_helper`, "is_teacher_for_student",
        enrollment && { p_school_id: sunrise.id, p_student_id: enrollment.student_id }, expected === 1);
    }
  } else if (!adminAal2) {
    for (const [table, list] of tables.slice(2).filter(([table]) => table !== "academic_years")) {
      await rows(`T06.${table}`, table, byId(first(list, sunrise)), 0);
    }
    await rows("T06.year_control", "academic_years", byId(first("years", sunrise)), 1);
  }
}

async function main() {
  const [role, expectedOrigin, filename, operation = "stage-c"] = process.argv.slice(2);
  const project = validateProject(expectedOrigin, process.env);
  const lifecycle = ["lifecycle-staff", "lifecycle-profile", "lifecycle-school"].includes(operation);
  if (!project || !roles.includes(role) || !filename || !process.stdin.isTTY || !process.stderr.isTTY ||
      (!lifecycle && !["stage-c", "t08"].includes(operation)) || (lifecycle && role === "admin-aal1")) {
    report("SETUP", "INCONCLUSIVE", undefined, "invalid_config_or_noninteractive");
    return;
  }
  const fixtures = JSON.parse(await readFile(filename, "utf8"));
  if (!fixtureLists.every((key) => Array.isArray(fixtures?.[key]) &&
      fixtures[key].every((row) => uuid.test(row?.id ?? "")))) {
    report("SETUP.fixtures", "INCONCLUSIVE", undefined, "invalid_manifest");
    return;
  }
  const actorRole = role === "teacher" ? "teacher" : "admin";
  const sunrise = fixtures.schools.find((row) => row.code === "SUNRISE-01" && row.status === "active");
  const actors = fixtures.staff.filter((row) => row.school_id === sunrise?.id && row.dev_role === actorRole);
  const actor = actors[0];
  const expectedStaffRole = role === "teacher" ? "teacher" : "school_admin";
  if (actors.length !== 1 || actor.staff_role !== expectedStaffRole || !actor.is_active ||
      actor.profile_status !== "active" || !uuid.test(actor.user_id ?? "")) {
    report("SETUP.actor", "INCONCLUSIVE", undefined, "fixture_missing_or_inactive");
    return;
  }

  const { createClient } = await import("@supabase/supabase-js");
  const client = createClient(project.url, project.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, options) => fetch(input, { ...options, redirect: "error" }) },
  });
  const email = await masked("Staff email (hidden): ");
  let password = email && await masked("Password (hidden): ");
  if (!password) {
    report("AUTH.signin", "INCONCLUSIVE", undefined, "cancelled");
    return;
  }
  const signedIn = await client.auth.signInWithPassword({ email: email.trim(), password });
  password = undefined;
  if (signedIn.error || signedIn.data.user?.id !== actor.user_id) {
    report("AUTH.signin", "INCONCLUSIVE", signedIn.error?.status, signedIn.error?.code ?? "wrong_fixture_account");
    return;
  }
  if (role === "admin-aal2") {
    const factors = await client.auth.mfa.listFactors();
    const factor = factors.data?.totp.find((item) => item.status === "verified");
    if (factors.error || !factor) {
      report("AUTH.factor", "INCONCLUSIVE", factors.error?.status, factors.error?.code ?? "verified_totp_missing");
      return;
    }
    let code = await masked("Current authenticator code (hidden): ");
    if (!/^\d{6}$/.test(code ?? "")) {
      report("AUTH.factor", "INCONCLUSIVE", undefined, "invalid_totp_input");
      return;
    }
    const verification = await client.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
    code = undefined;
    if (verification.error) {
      report("AUTH.factor", "INCONCLUSIVE", verification.error.status, verification.error.code);
      return;
    }
  }
  const verified = await client.auth.getUser();
  const assurance = await client.auth.mfa.getAuthenticatorAssuranceLevel();
  if (verified.error || verified.data.user?.id !== actor.user_id || assurance.error ||
      assurance.data?.currentLevel !== (role === "admin-aal2" ? "aal2" : "aal1")) {
    report("AUTH.session", "INCONCLUSIVE", verified.error?.status ?? assurance.error?.status, "session_or_aal_mismatch");
    return;
  }
  report("AUTH.session", "PASS");
  if (lifecycle) {
    await runLifecycle(client, role, fixtures, actor, operation.slice("lifecycle-".length), masked, report);
  } else if (operation === "t08") {
    await runT08(client, role, sunrise.id, masked, report);
  } else {
    await runChecks(client, role, fixtures, actor);
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await main().catch(() => report("RUN", "INCONCLUSIVE", undefined, "unexpected_error"));
}
