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
  return match(node) ? node : findElement(node.props.children, match);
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
    "../components/shared/LiveMessagesWorkspace": { LiveMessagesWorkspace: "test-messages" },
    "../components/shared/LiveLearningWorkspace": { LiveFamilyLearning: "test-learning" },
    "../components/shared/LiveTimetableWorkspace": { clock: v => String(v) },
    "../components/shared/LiveExtendedWorkspace": { rupees: v => String(v) },
  });

  const render = () => LiveFamilyDashboard({ children: [] });
  const signOutBtn = tree => findElement(tree, node => node.type === "button");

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
