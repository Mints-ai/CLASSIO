import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { transformSync } from "next/dist/build/swc/index.js";
import { createLogoutAction } from "../../lib/auth/client-logout.ts";

const require = createRequire(import.meta.url);
const serverSuccess = () => Response.json({ ok: true });
const serverFailure = () => Response.json({ error: "unavailable" }, { status: 503 });

function loadComponent(path, modules) {
  const { code } = transformSync(readFileSync(new URL(path, import.meta.url), "utf8"), {
    filename: path,
    jsc: {
      parser: { syntax: "typescript", tsx: true },
      transform: { react: { runtime: "automatic" } },
    },
    module: { type: "commonjs" },
  });
  const exports = {};
  const load = name => modules[name] ?? require(name);
  new Function("require", "exports", code)(load, exports);
  return exports;
}

function findElement(node, match) {
  if (Array.isArray(node)) return node.map(child => findElement(child, match)).find(Boolean);
  if (!node?.props) return undefined;
  if (match(node)) return node;
  if (typeof node.type === "function") return findElement(node.type(node.props), match);
  return findElement(node.props.children, match);
}

test("createLogoutAction with resetOnSuccess returns to idle and can be reused", async () => {
  const calls = [];
  let resets = 0;
  const signOut = createLogoutAction({
    requestServerLogout: async () => serverSuccess(),
    signOutInBrowser: async () => ({ error: null }),
    navigateToLogin: () => { resets++; calls.push("onSuccess"); },
    resetOnSuccess: true,
    setStatus: status => calls.push(status),
  });

  assert.equal(await signOut(), true);
  assert.equal(await signOut(), true);
  assert.equal(resets, 2);
  assert.deepEqual(calls, [
    "pending", "onSuccess", "idle",
    "pending", "onSuccess", "idle",
  ]);
});

test("LiveFamilyDashboard renders logout failure, disables pending button and retries", async () => {
  let status = "idle";
  let navigated = 0;
  let requests = 0;
  const errorMessage = "Sign-out could not be completed. Your session may still be active. Please try again.";
  const signOut = createLogoutAction({
    requestServerLogout: async () => ++requests === 1 ? serverFailure() : serverSuccess(),
    signOutInBrowser: async () => ({ error: new Error("SDK error") }),
    navigateToLogin: () => { navigated++; },
    setStatus: value => { status = value; },
  });

  let lastSignOut;
  const { default: LiveFamilyDashboard } = loadComponent("../../app/student/live-family-dashboard.tsx", {
    react: {
      useState: initial => [typeof initial === "function" ? initial() : initial, () => {}],
      useEffect: () => {},
    },
    "../../lib/auth/useStaffLogout": {
      useStaffLogout: () => ({
        signOut: () => (lastSignOut = signOut()),
        signingOut: status === "pending",
        logoutError: status === "failed" ? errorMessage : null,
      }),
    },
    "../../lib/supabase/client": { createSupabaseBrowserClient: () => ({}) },
    "../components/shared/LiveMessagesWorkspace": { LiveMessagesWorkspace: "test-messages", useMessageDrafts: () => [{}, () => {}] },
    "../components/shared/LiveLearningWorkspace": { LiveFamilyLearning: "test-learning" },
    "./LiveFamilyAttendance": { LiveFamilyAttendance: "test-attendance" },
    "../components/shared/LiveTimetableWorkspace": { clock: v => String(v) },
    "../components/shared/LiveExtendedWorkspace": { rupees: v => String(v) },
  });

  const render = () => LiveFamilyDashboard({ children: [] });
  const signOutBtn = tree => findElement(tree, node => node.type === "button" &&
    ["Sign out", "Signing out…"].includes(node.props.children));

  signOutBtn(render()).props.onClick();
  const first = lastSignOut;
  const pendingBtn = signOutBtn(render());
  assert.equal(pendingBtn.props.disabled, true);
  assert.equal(pendingBtn.props.children, "Signing out…");

  await first;
  const failedTree = render();
  assert.equal(navigated, 0);
  assert.equal(findElement(failedTree, node => node.props.role === "alert").props.children, errorMessage);
  assert.equal(signOutBtn(failedTree).props.disabled, false);

  signOutBtn(failedTree).props.onClick();
  await lastSignOut;
  assert.equal(navigated, 1);
});

test("family attendance reads the selected enrollment and distinguishes empty, failed and stale responses", async () => {
  const children = [
    { enrollment_id: "enrollment-a", student_id: "child-a", school_id: "school" },
    { enrollment_id: "enrollment-b", student_id: "child-b", school_id: "school" },
  ];
  const history = [
    { enrollment_id: "prior-a", student_id: "child-a", school_id: "school" },
    { enrollment_id: "foreign", student_id: "child-a", school_id: "another-school" },
  ];
  const state = [], reads = [];
  let cursor, previousDeps, cancel, nextEffect;
  const { default: Dashboard } = loadComponent("../../app/student/live-family-dashboard.tsx", {
    react: {
      useState(initial) {
        const index = cursor++;
        if (!(index in state)) state[index] = initial;
        return [state[index], next => { state[index] = typeof next === "function" ? next(state[index]) : next; }];
      },
      useEffect(effect, deps) {
        if (!previousDeps || deps.some((value, i) => value !== previousDeps[i])) {
          nextEffect = effect;
          previousDeps = deps;
        }
      },
    },
    "../../lib/auth/useStaffLogout": { useStaffLogout: () => ({}) },
    "../../lib/supabase/client": { createSupabaseBrowserClient: () => ({
      rpc(name, args) {
        assert.equal(name, "get_my_child_attendance");
        return new Promise(resolve => reads.push({ id: args.p_enrollment_id, resolve }));
      },
    }) },
    "../components/shared/LiveMessagesWorkspace": { LiveMessagesWorkspace: "test-messages", useMessageDrafts: () => [{}, () => {}] },
    "../components/shared/LiveLearningWorkspace": { LiveFamilyLearning: "test-learning" },
    "./LiveFamilyAttendance": {
      LiveFamilyAttendance: ({ rows }) => rows.length
        ? { type: "span", props: { children: rows[0].status === "present" ? "Present" : rows[0].status === "absent" ? "Absent" : "Not marked" } }
        : { type: "p", props: { children: "No attendance records for this enrolment yet." } },
    },
    "../components/shared/LiveTimetableWorkspace": { clock: String },
    "../components/shared/LiveExtendedWorkspace": { rupees: String },
  });
  function render() {
    cursor = 0;
    const tree = Dashboard({ children, history, modules: ["attendance", "learning", "messages"] });
    if (nextEffect) {
      cancel?.();
      cancel = nextEffect();
      nextEffect = undefined;
    }
    return tree;
  }
  const text = (tree, value) => findElement(tree, node => node.props.children === value);
  const respond = async (read, result) => { read.resolve(result); await Promise.resolve(); };
  cursor = 0;
  const portal = Dashboard({ children, history, modules: ["attendance", "learning", "messages"] });
  assert.equal(text(portal, "fees"), undefined);
  text(portal, "learning").props.onClick();
  assert.equal(findElement(render(), node => node.type === "test-learning").props.child, children[0]);
  text(render(), "messages").props.onClick();
  assert.equal(findElement(render(), node => node.type === "test-messages").props.child, children[0]);
  text(render(), "attendance").props.onClick();
  assert.ok(text(render(), "Loading attendance…"));
  assert.equal(reads[0].id, "enrollment-a");
  await respond(reads[0], { data: [{ attendance_date: "2026-12-09", status: "present" }], error: null });
  assert.ok(text(render(), "Present"));

  const prior = findElement(render(), node => node.type === "select" && node.props.value === "");
  assert.ok(findElement(prior, node => node.type === "option" && node.props.value === "prior-a"));
  assert.equal(findElement(prior, node => node.type === "option" && node.props.value === "foreign"), undefined);
  prior.props.onChange({ target: { value: "prior-a" } });
  render();
  assert.equal(reads[1].id, "prior-a");

  const selectChild = (tree, value) => findElement(tree, node =>
    node.type === "select" && [children[0].enrollment_id, children[1].enrollment_id].includes(node.props.value)
  ).props.onChange({ target: { value } });
  selectChild(render(), "enrollment-b");
  assert.ok(text(render(), "Loading attendance…"));
  assert.equal(reads[2].id, "enrollment-b");
  await respond(reads[2], { data: [], error: null });
  await respond(reads[1], { data: [{ attendance_date: "2026-11-01", status: "absent" }], error: null });
  assert.ok(text(render(), "No attendance records for this enrolment yet."));
  assert.equal(text(render(), "Absent"), undefined);

  selectChild(render(), "enrollment-a");
  assert.ok(text(render(), "Loading attendance…"));
  assert.equal(text(render(), "Present"), undefined);
  await respond(reads[3], { data: null, error: { code: "42501" } });
  assert.ok(text(render(), "Unable to load attendance. Select Refresh to try again."));
  assert.equal(text(render(), "No attendance records for this enrolment yet."), undefined);
  text(render(), "Refresh").props.onClick();
  assert.ok(text(render(), "Loading attendance…"));
  await respond(reads[4], { data: [{ attendance_date: "2026-12-10", status: "not_marked" }], error: null });
  assert.ok(text(render(), "Not marked"));
});

test("parent route opens only the attendance view after app opt-in and a family-enabled database", async () => {
  let mode = "supabase", enabled = false, pilot = { data: false, error: null };
  let auth = { status: "unauthenticated" };
  let family = { status: "ready", children: [{ enrollment_id: "linked" }], history: [] };
  let databaseReads = 0;
  const config = { getAuthMode: () => mode, enabledFamilyModules: () => enabled ? ["attendance"] : [] };
  const { default: StudentPage } = loadComponent("../../app/student/page.tsx", {
    "next/navigation": { redirect: (path) => { throw Error(path); } },
    "../../lib/supabase/config": config,
    "../../lib/auth/server-auth": { resolveAuthenticatedStaff: async () => auth },
    "../../lib/auth/live-family": { resolveLiveFamily: async () => family },
    "../../lib/supabase/server": { createSupabaseServerClient: async () => ({
      rpc: async name => { assert.equal(name, "is_staff_only_pilot_mode"); databaseReads++; return pilot; },
    }) },
    "./demo-student-page": { __esModule: true, default: "demo" },
    "../components/shared/ServiceUnavailableView": { ServiceUnavailableView: "unavailable" },
    "./live-family-dashboard": { __esModule: true, default: "family" },
    "./parent-attendance-sign-in": { __esModule: true, default: "sign-in" },
  });
  const { sanitizeInternalRedirect } = loadComponent("../../lib/auth/redirect.ts", {
    "../supabase/config": config,
  });
  await assert.rejects(StudentPage(), /family_unavailable/);
  assert.equal(databaseReads, 0);
  assert.equal(sanitizeInternalRedirect("/student"), "/");
  enabled = true;
  assert.equal(sanitizeInternalRedirect("/student"), "/student");
  assert.equal(sanitizeInternalRedirect("/student/other"), "/");
  assert.equal(sanitizeInternalRedirect("/family/invite"), "/");
  pilot = { data: true, error: null };
  await assert.rejects(StudentPage(), /family_unavailable/);
  pilot = { data: null, error: { code: "PGRST202" } };
  assert.equal((await StudentPage()).type, "unavailable");
  pilot = { data: false, error: null };
  assert.equal((await StudentPage()).type, "sign-in");
  auth = { status: "denied", reason: "family_unavailable" };
  const dashboard = await StudentPage();
  assert.equal(dashboard.type, "family");
  assert.deepEqual(dashboard.props.modules, ["attendance"]);
  assert.equal(dashboard.props.children[0].enrollment_id, "linked");
  family = { status: "denied" };
  await assert.rejects(StudentPage(), /family_unavailable/);
  auth = { status: "authorized", staff: { role: "teacher" } };
  await assert.rejects(StudentPage(), /\/teacher/);
  mode = "demo";
  assert.equal((await StudentPage()).type, "demo");
});

test("FamilyInvitePage keeps signedIn state on logout failure and clears on retry", async () => {
  let status = "idle";
  let requests = 0;
  let signedIn = true;
  let sent = true;
  let email = "parent@example.com";
  let otp = "123456";
  const errorMessage = "Sign-out could not be completed. Your session may still be active. Please try again.";
  let hookOnSuccess;

  const signOut = createLogoutAction({
    requestServerLogout: async () => ++requests === 1 ? serverFailure() : serverSuccess(),
    signOutInBrowser: async () => ({ error: new Error("SDK error") }),
    navigateToLogin: () => hookOnSuccess?.(),
    resetOnSuccess: true,
    setStatus: value => { status = value; },
  });

  // Render with controlled state sequence matching FamilyInvitePage's 8 useState calls
  let callIndex = 0;
  let lastSignOut;
  const { default: InvitePage } = loadComponent("../../app/family/invite/page.tsx", {
    react: {
      useState: () => {
        const states = [
          [email, v => { email = v; }],
          ["", () => {}],
          [otp, v => { otp = v; }],
          [signedIn, v => { signedIn = v; }],
          [sent, v => { sent = v; }],
          [false, () => {}],
          ["", () => {}],
          [true, () => {}],
        ];
        return states[callIndex++];
      },
      useEffect: () => {},
    },
    "next/navigation": { useRouter: () => ({ replace: () => {}, refresh: () => {} }) },
    "next/link": "a",
    "../../../lib/supabase/client": { createSupabaseBrowserClient: () => ({}) },
    "../../../lib/supabase/config": { getAuthMode: () => "supabase" },
    "../../../lib/auth/useStaffLogout": {
      useStaffLogout: opts => {
        hookOnSuccess = opts?.onSuccess;
        return {
          signOut: () => (lastSignOut = signOut()),
          signingOut: status === "pending",
          logoutError: status === "failed" ? errorMessage : null,
        };
      },
    },
  });

  const render = () => {
    callIndex = 0;
    return InvitePage();
  };
  const switchBtn = tree => findElement(tree, node =>
    node.type === "button" && (node.props.children === "Use another account" || node.props.children === "Signing out…")
  );
  const activateBtn = tree => findElement(tree, node =>
    node.type === "button" && node.props.children === "Activate family account"
  );

  switchBtn(render()).props.onClick();
  const first = lastSignOut;
  const pendingTree = render();
  assert.equal(switchBtn(pendingTree).props.disabled, true);
  assert.equal(activateBtn(pendingTree).props.disabled, true);

  await first;
  const failedTree = render();
  assert.equal(signedIn, true);
  assert.equal(sent, true);
  assert.equal(email, "parent@example.com");
  assert.equal(findElement(failedTree, node => node.props.role === "alert").props.children, errorMessage);
  assert.equal(switchBtn(failedTree).props.disabled, false);

  switchBtn(failedTree).props.onClick();
  await lastSignOut;
  assert.equal(signedIn, false);
  assert.equal(sent, false);
  assert.equal(email, "");
  assert.equal(otp, "");
  assert.equal(status, "idle");
});
