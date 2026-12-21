import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createBrowserClient, createServerClient } from "@supabase/ssr";
import { NextRequest } from "next/server";
import { transformSync } from "next/dist/build/swc/index.js";
import { createLogoutAction } from "../../lib/auth/client-logout.ts";
import { handleLogoutPost } from "../../lib/auth/logout-handler.ts";

const serverSuccess = () => Response.json({ ok: true });
const serverFailure = () => Response.json({ error: "unavailable" }, { status: 503 });
const reject = async () => { throw new Error("network failure"); };

function logoutFixture(requestServerLogout, signOutInBrowser = async () => ({ error: null })) {
  const calls = [];
  const signOut = createLogoutAction({
    async requestServerLogout() {
      calls.push("server");
      return requestServerLogout();
    },
    async signOutInBrowser() {
      calls.push("fallback");
      return signOutInBrowser();
    },
    navigateToLogin: () => calls.push("navigate"),
    setStatus: status => calls.push(status),
  });
  return { calls, signOut };
}

test("confirmed server logout navigates without a browser fallback", async () => {
  const { calls, signOut } = logoutFixture(serverSuccess);
  await signOut();
  assert.deepEqual(calls, ["pending", "server", "navigate"]);
});

test("HTTP 503, a rejected request and an unconfirmed 200 use the browser fallback", async () => {
  for (const request of [serverFailure, reject, () => Response.json({ ok: false })]) {
    const { calls, signOut } = logoutFixture(request);
    await signOut();
    assert.deepEqual(calls, ["pending", "server", "fallback", "navigate"]);
  }
});

test("a returned or thrown SDK error after server failure leaves the user on the page", async () => {
  for (const fallback of [async () => ({ error: new Error("SDK error") }), reject]) {
    const { calls, signOut } = logoutFixture(serverFailure, fallback);
    await signOut();
    assert.deepEqual(calls, ["pending", "server", "fallback", "failed"]);
  }
});

test("sign-out can be retried after failure and suppresses duplicate submissions", async () => {
  let release;
  const server = new Promise(resolve => { release = resolve; });
  let requests = 0;
  const { calls, signOut } = logoutFixture(
    () => ++requests === 1 ? server : serverSuccess(),
    reject,
  );
  const first = signOut();
  await signOut();
  assert.deepEqual(calls, ["pending", "server"]);
  release(serverFailure());
  await first;
  await signOut();
  await signOut();
  assert.deepEqual(calls, [
    "pending", "server", "fallback", "failed",
    "pending", "server", "navigate",
  ]);
});

test("server SDK logout expires all Auth cookie chunks and a fresh browser client finds no session", async (t) => {
  const project = "https://exampledev.supabase.co";
  const key = "sb_publishable_fixture";
  const cookieName = "sb-exampledev-auth-token";
  const user = { id: "test-user" };
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  const jwtPart = value => Buffer.from(JSON.stringify(value)).toString("base64url");
  const session = {
    access_token: `${jwtPart({ alg: "HS256", typ: "JWT" })}.${jwtPart({ sub: user.id, exp: expiresAt })}.fixture`,
    refresh_token: "offline-fixture",
    expires_at: expiresAt,
    user,
  };
  const value = "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url");
  const jar = new Map([
    [`${cookieName}.0`, value.slice(0, 90)],
    [`${cookieName}.1`, value.slice(90)],
    ["classio_demo", "synthetic"],
  ]);
  const getAll = () => [...jar].map(([name, value]) => ({ name, value }));
  const updates = [];
  const upstream = t.mock.fn(async (input, options) => {
    const url = new URL(input);
    assert.equal(url.origin, project);
    assert.equal(url.pathname, "/auth/v1/logout");
    assert.equal(url.searchParams.get("scope"), "global");
    assert.equal(options.method, "POST");
    return new Response(null, { status: 204 });
  });
  const browser = () => createBrowserClient(project, key, {
    isSingleton: false,
    auth: { autoRefreshToken: false, detectSessionInUrl: false },
    cookies: { getAll, setAll: () => assert.fail("Unexpected browser cookie write") },
    global: { fetch: () => assert.fail("Unexpected browser Auth request") },
  });
  const previousClient = browser();
  assert.equal((await previousClient.auth.getSession()).data.session?.user.id, user.id);

  const previousMode = process.env.NEXT_PUBLIC_CLASSIO_AUTH_MODE;
  process.env.NEXT_PUBLIC_CLASSIO_AUTH_MODE = "supabase";
  t.after(() => {
    if (previousMode === undefined) delete process.env.NEXT_PUBLIC_CLASSIO_AUTH_MODE;
    else process.env.NEXT_PUBLIC_CLASSIO_AUTH_MODE = previousMode;
  });
  const request = new NextRequest("http://localhost:3000/api/auth/logout", {
    method: "POST",
    headers: { host: "localhost:3000", origin: "http://localhost:3000" },
  });
  const { signOut, calls } = logoutFixture(async () => {
    const response = await handleLogoutPost(request, async () => createServerClient(project, key, {
      cookies: { getAll, setAll: changes => updates.push(...changes) },
      global: { fetch: upstream },
    }));
    assert.equal(response.status, 200);
    assert.match(response.headers.get("Cache-Control") ?? "", /no-store/);

    // Model the browser applying the route's response cookie changes.
    for (const { name, value, options } of updates) {
      response.cookies.set(name, value, options);
      if (options.maxAge === 0) jar.delete(name);
    }
    const responseCookies = response.headers.getSetCookie();
    assert.equal(responseCookies.length, 2);
    assert.ok(responseCookies.every(header => header.includes("Max-Age=0")));
    return response;
  });
  await signOut();

  assert.deepEqual(calls, ["pending", "server", "navigate"]);
  assert.equal(upstream.mock.callCount(), 1);
  assert.deepEqual(updates.map(entry => entry.name).sort(), [`${cookieName}.0`, `${cookieName}.1`]);
  assert.deepEqual([...jar], [["classio_demo", "synthetic"]]);
  assert.equal((await previousClient.auth.getSession()).data.session, null);
  assert.equal((await browser().auth.getSession()).data.session, null);
});

const require = createRequire(import.meta.url);
const componentReact = {
  useState: initial => [initial, () => {}],
  useRef: current => ({ current }),
  useCallback: callback => callback,
  useEffect: () => {},
};

// Evaluate the actual component JSX with controlled hooks and browser APIs.
function loadComponent(path, modules, browser = {}) {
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
  new Function("require", "exports", "window", "document", code)(
    load, exports, browser.window, browser.document,
  );
  return exports;
}

function findElement(node, match) {
  if (Array.isArray(node)) return node.map(child => findElement(child, match)).find(Boolean);
  if (!node?.props) return undefined;
  return match(node) ? node : findElement(node.props.children, match);
}

test("family messaging acknowledges only incoming messages from the selected child's accessible thread", async () => {
  const receipts = [];
  const child = { school_id: "school", enrollment_id: "a" };
  let threads = [
    { id: "one", school_id: "school", enrollment_id: "a", counterpart: "Assigned" },
    { id: "two", school_id: "school", enrollment_id: "b", counterpart: "Sibling" },
  ];
  const db = {
    async rpc(name, args) {
      if (name === "list_my_conversations") return { data: threads };
      if (name === "get_family_message_contacts") return { data: [] };
      if (name === "acknowledge_family_messages") receipts.push(args);
      return { data: 1 };
    },
    from() { return this; }, select() { return this; }, eq() { return this; }, order() { return this; },
    async limit() {
      return { data: [
        { id: "incoming", sender_role: "teacher", body: "New" },
        { id: "own", sender_role: "family", body: "Own" },
        { id: "old", sender_role: "teacher", body: "Old", delivered_at: "previous" },
      ] };
    },
  };
  let index, effect, tick;
  const state = [];
  const { LiveMessagesWorkspace } = loadComponent("../../app/components/shared/LiveMessagesWorkspace.tsx", {
    react: {
      ...componentReact,
      useEffect(fn) { effect = fn; },
      useState(initial) {
        const i = index++;
        if (!(i in state)) state[i] = initial;
        return [state[i], value => { state[i] = typeof value === "function" ? value(state[i]) : value; }];
      },
    },
    "../../../lib/supabase/client": { createSupabaseBrowserClient: () => db },
  }, {
    window: { setInterval(fn) { tick = fn; }, clearInterval() {} },
    document: { hidden: false },
  });
  let drafts = {
    one: { enrollmentId: "a", text: "Current child draft" },
    two: { enrollmentId: "b", text: "Sibling draft" },
  };
  const render = () => {
    index = 0;
    return LiveMessagesWorkspace({ child, draftState: [drafts, update => { drafts = update(drafts); }] });
  };
  const flush = () => new Promise(resolve => setImmediate(resolve));
  render();
  const stop = effect();
  await flush();
  const list = render();
  assert.equal(findElement(list, node => node.props.children === "Sibling"), undefined);
  assert.equal(receipts.length, 0);
  findElement(list, node => node.type === "button" && node.props["aria-pressed"] === false).props.onClick();
  stop();
  render();
  const cleanup = effect();
  await flush();
  assert.deepEqual(receipts, [{ p_school_id: "school", p_thread_id: "one", p_message_ids: ["incoming"] }]);
  assert.ok(findElement(render(), node => node.props.children === "New"));
  assert.equal(findElement(render(), node => node.type === "textarea").props.value, "Current child draft");
  threads = [];
  tick();
  await flush();
  assert.equal(findElement(render(), node => node.props.children === "New"), undefined);
  assert.deepEqual(drafts, { two: { enrollmentId: "b", text: "Sibling draft" } });
  cleanup();
});

test("teacher message polling pauses during sign-out and resumes when sign-out fails", async () => {
  const effects = [];
  let polls = 0;
  let tick;
  const { LiveMessagesWorkspace } = loadComponent("../../app/components/shared/LiveMessagesWorkspace.tsx", {
    react: { ...componentReact, useEffect: effect => effects.push(effect) },
    "../../../lib/supabase/client": {
      createSupabaseBrowserClient: () => ({
        rpc: async name => {
          if (name === "get_teacher_message_contacts") return { data: [], error: null };
          assert.equal(name, "list_my_conversations");
          polls++;
          return { data: [], error: null };
        },
      }),
    },
  }, {
    window: {
      setInterval(callback, delay) {
        assert.equal(delay, 10000);
        tick = callback;
        return 1;
      },
      clearInterval(id) {
        assert.equal(id, 1);
        tick = undefined;
      },
    },
    document: { hidden: false },
  });
  const startPollingEffect = pollingPaused => {
    effects.length = 0;
    LiveMessagesWorkspace({ pollingPaused, draftState: [{}, () => {}] });
    return effects[0]();
  };

  const stopPolling = startPollingEffect(false);
  assert.equal(polls, 1);
  const queuedTick = tick;
  queuedTick();
  assert.equal(polls, 1, "overlapping polls are skipped");
  await new Promise(resolve => setImmediate(resolve));
  queuedTick();
  assert.equal(polls, 2);
  stopPolling();
  assert.equal(startPollingEffect(true), undefined);
  assert.equal(tick, undefined);
  queuedTick();
  assert.equal(polls, 2);

  const stopRecoveredPolling = startPollingEffect(false);
  assert.equal(polls, 3);
  stopRecoveredPolling();
});

for (const screen of ["staff", "MFA"]) {
  test(`${screen} renders the shared logout failure, disables pending action and can retry`, async () => {
    let status = "idle";
    let navigated = 0;
    let requests = 0;
    let refreshes = 0;
    let timer;
    let refreshing = false;
    let stateIndex = 0;
    const state = [];
    const effects = [];
    const logoutRef = { current: false };
    const errorMessage = "Sign-out could not be completed. Your session may still be active. Please try again.";
    const signOut = createLogoutAction({
      requestServerLogout: async () => ++requests === 1 ? serverFailure() : serverSuccess(),
      signOutInBrowser: async () => ({ error: new Error("SDK error") }),
      navigateToLogin: () => { navigated++; },
      setStatus: value => { status = value; },
    });
    const logoutModule = {
      useStaffLogout: () => ({
        signOut,
        signingOut: status === "pending",
        logoutError: status === "failed" ? errorMessage : null,
      }),
    };
    const component = screen === "staff"
      ? loadComponent("../../app/components/shared/LiveStaffShell.tsx", {
        react: {
          ...componentReact,
          useState(initial) {
            const index = stateIndex++;
            if (!(index in state)) state[index] = initial;
            return [state[index], value => { state[index] = value; }];
          },
          useTransition: () => [refreshing, callback => callback()],
          useRef: () => logoutRef,
          useEffect: effect => effects.push(effect),
        },
        "next/navigation": { useRouter: () => ({ refresh: () => { refreshes++; } }) },
        "./BentoShell": { BentoShell: "test-bento-shell" },
        "./LiveAcademicWorkspace": { LiveAcademicWorkspace: "test-live-academics" },
        "./LiveExtendedWorkspace": { LiveExtendedWorkspace: "test-live-extended" },
        "./LiveFamilyManagement": { LiveFamilyManagement: "test-live-families" },
        "./LiveLearningWorkspace": { LiveLearningWorkspace: "test-live-learning" },
        "./LiveMessagesWorkspace": { LiveMessagesWorkspace: "test-live-messages", useMessageDrafts: () => [{}, () => {}] },
        "./LiveOperationsWorkspace": { LiveOperationsWorkspace: "test-live-operations" },
        "./LiveTeacherRegister": { LiveTeacherRegister: "test-live-teacher-register" },
        "./LiveTeacherOverview": { LiveTeacherOverview: "test-live-teacher-overview" },
        "./LiveTimetableWorkspace": { LiveTimetableWorkspace: "test-live-timetable" },
        "./LiveTeacherTimetable": { LiveTeacherTimetable: "test-live-teacher-timetable" },
        "../../../lib/auth/useStaffLogout": logoutModule,
        "../../../lib/supabase/client": { createSupabaseBrowserClient: () => assert.fail("Unexpected notification request") },
      }, {
        window: {
          setInterval(callback, milliseconds) {
            assert.equal(milliseconds, 15000);
            timer = callback;
            return 1;
          },
          clearInterval(id) {
            assert.equal(id, 1);
            timer = undefined;
          },
        },
        document: { hidden: false },
      }).LiveStaffShell
      : loadComponent("../../app/mfa/mfa-client.tsx", {
        react: {
          ...componentReact,
          useState: initial => componentReact.useState(initial?.kind === "loading"
            ? { kind: "error", message: "MFA unavailable" }
            : initial),
        },
        "next/navigation": { useRouter: () => ({
          replace: () => assert.fail("Unexpected router navigation"),
          refresh: () => assert.fail("Unexpected router refresh"),
        }) },
        "../../lib/auth/useStaffLogout": logoutModule,
        "../../lib/supabase/client": {},
        "../../lib/auth/mfa-helpers": {},
      }).default;
    let operations = { status: "ready", admissions: [], notices: [], attendance: {}, today: "2026-12-03" };
    const render = (messagingEnabled = false, role = screen === "staff" ? "teacher" : "school_admin") => {
      effects.length = 0;
      stateIndex = 0;
      return component({
        messagingEnabled,
        staff: { fullName: "Dev Staff", schoolName: "Test School", schoolCode: "TEST", role, aal: "aal1" },
        academics: { status: "ready", data: { year: null, classes: [], staff: [] } },
        operations,
        timetable: { status: "ready", periods: [] },
      });
    };
    const control = tree => screen === "staff" ? tree : findElement(tree, node => node.type === "button");
    const handler = node => node.props[screen === "staff" ? "onLogout" : "onClick"];
    const disabled = node => node.props[screen === "staff" ? "signingOut" : "disabled"];
    const returnToSignIn = tree => findElement(tree, node => node.type === "button" && node.props.children === "Return to Sign In");

    if (screen === "staff") {
      const hasMessages = item => item.id === "messages";
      assert.equal(render().props.railItems.some(hasMessages), false);
      assert.equal(render(true).props.railItems.some(hasMessages), true);
      assert.equal(render(true).props.topTabs.some(hasMessages), true);
      assert.equal(render(true, "school_admin").props.railItems.some(hasMessages), false);
    }
    const initial = render();
    let stopTimer;
    let refreshWorkspace;
    if (screen === "staff") {
      assert.equal(initial.props.onResetDemo, undefined);
      stopTimer = effects[0]();
      timer();
      const overview = tree => findElement(tree, node => node.type === "test-live-teacher-overview").props;
      refreshWorkspace = overview(initial).onRefresh;
      assert.equal(refreshes, 1);
      assert.equal(overview(initial).operations, operations);
      refreshing = true;
      assert.equal(overview(render()).attendanceLoading, true);
      refreshing = false;
      assert.equal(overview(render()).operations.status, "unavailable");
      operations = { ...operations };
      assert.equal(overview(render()).operations, operations);
    }
    const first = handler(control(initial))();
    if (screen === "staff") {
      timer();
      refreshWorkspace();
      assert.equal(refreshes, 1);
      stopTimer();
    }
    const pending = render();
    assert.equal(disabled(control(pending)), true);
    if (screen === "MFA") assert.equal(returnToSignIn(pending).props.disabled, true);
    if (screen === "staff") {
      assert.equal(effects[0](), undefined);
      assert.equal(timer, undefined);
    }
    await first;
    const failed = render();
    assert.equal(navigated, 0);
    assert.equal(findElement(failed, node => node.props.role === "alert").props.children, errorMessage);
    assert.equal(disabled(control(failed)), false);
    if (screen === "staff") {
      stopTimer = effects[0]();
      timer();
      assert.equal(refreshes, 2);
      stopTimer();
    }
    const retry = screen === "MFA" ? returnToSignIn(failed) : control(failed);
    assert.equal(disabled(retry), false);
    await handler(retry)();
    assert.equal(navigated, 1);
    if (screen === "staff") {
      refreshWorkspace();
      assert.equal(refreshes, 2);
    }
  });
}
