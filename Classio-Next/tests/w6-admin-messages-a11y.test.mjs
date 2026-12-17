import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { transformSync } from "next/dist/build/swc/index.js";

const require = createRequire(import.meta.url);

function loadModule(relPath, modules) {
  const { code } = transformSync(readFileSync(new URL(relPath, import.meta.url), "utf8"), {
    filename: relPath,
    jsc: {
      parser: { syntax: "typescript", tsx: true },
      transform: { react: { runtime: "automatic" } },
    },
    module: { type: "commonjs" },
  });
  const exports = {};
  new Function("require", "exports", code)(name => modules[name] ?? require(name), exports);
  return exports;
}

function collectText(node) {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(collectText).join(" ");
  if (node.props) return collectText(node.props.children);
  return "";
}

function renderWorkspace(name, props, modules = {}) {
  const state = [];
  let index;
  const component = loadModule(`../app/components/shared/${name}.tsx`, {
    react: { useState(initial) {
      const i = index++;
      if (!(i in state)) state[i] = initial;
      return [state[i], value => {
        state[i] = typeof value === "function" ? value(state[i]) : value;
      }];
    } },
    "./BentoShell": { SharedModalBackdrop: "modal" },
    ...modules,
  })[name];
  return () => {
    index = 0;
    return component(props);
  };
}

function findElement(node, match) {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findElement(child, match);
      if (found) return found;
    }
  }
  if (node?.props) return match(node) ? node : findElement(node.props.children, match);
}

test("occupied places and enrolled pupils follow both roster filters", () => {
  const classes = ["A", "B"].map(id => ({
    id, name: id, teachers: [],
    pupils: ["Anaya", "Rohan"].map(full_name => ({
      id: id + full_name, full_name, enrollmentId: id + full_name, admission_code: "AC", rollNumber: "1",
    })),
  }));
  const render = renderWorkspace("LiveAcademicWorkspace", {
    view: "people", isAdmin: true,
    result: { status: "ready", data: { classes, staff: [], year: { name: "2026-27" } } },
  });
  const text = () => collectText(render()).replace(/\s+/g, " ");
  assert.match(text(), /Enrolled pupils 4 Occupied places 4/);
  findElement(render(), n => n.type === "select" && n.props.value === "all").props.onChange({ target: { value: "B" } });
  assert.match(text(), /Enrolled pupils 2 Occupied places 2/);
  const search = value => findElement(render(), n => n.type === "input" && n.props.placeholder?.startsWith("Name,")).props.onChange({ target: { value } });
  search(" aNaYa ");
  assert.match(text(), /Enrolled pupils 1 Occupied places 1/);
  assert.doesNotMatch(text(), /Rohan/);
  search("unknown");
  assert.match(text(), /Enrolled pupils 0 Occupied places 0/);
});

test("two stale admission tabs confirm the same ID without claiming fresh alerts", async t => {
  t.mock.method(globalThis, "FormData", function () { return { get: () => "123" }; });
  let refreshes = 0;
  const tab = () => renderWorkspace("LiveOperationsWorkspace", {
    view: "admissions", isAdmin: true, schoolId: "school", onRefresh: () => refreshes++,
    academics: { status: "ready", data: { year: { name: "2026" }, classes: [] } },
    result: { status: "ready", admissions: [{ id: "app", pupil_name: "Anaya", status: "offered" }] },
  }, { "../../../lib/supabase/client": { createSupabaseBrowserClient: () => ({
    rpc: async () => ({ data: "same-enrolment", error: null }),
  }) } });
  const tabs = [tab(), tab()];
  for (const render of tabs) findElement(render(), n => n.type === "button" && collectText(n) === "Enrol pupil").props.onClick();
  for (const render of tabs) {
    await findElement(render(), n => n.type === "form").props.onSubmit({ preventDefault() {} });
    assert.match(collectText(render()), /Enrolment confirmed/);
    assert.doesNotMatch(collectText(render()), /notifications created/);
  }
  assert.equal(refreshes, 2);
});

test("staff invite distinguishes pending delivery from retry and preserves the request ID", async t => {
  const requests = [];
  let respond;
  t.mock.method(globalThis, "fetch", (_, options) => new Promise(resolve => {
    requests.push(JSON.parse(options.body).requestId);
    respond = resolve;
  }));
  const render = renderWorkspace("LiveAcademicWorkspace", {
    view: "classes", isAdmin: true, onRefresh() {},
    result: { status: "ready", data: { classes: [], staff: [], year: null } },
    adminManagement: { status: "ready", data: {
      years: [], classes: [], assignments: [], enrollments: [], students: [],
      staff: [{ id: "s1", staff_role: "teacher", is_active: true, user_id: null, email: "a@example.com" }],
    } },
  });
  const click = label => findElement(render(), n => n.type === "button" && collectText(n) === label).props.onClick();
  const finish = async (status, body) => {
    respond(Response.json(body, { status }));
    await new Promise(resolve => setImmediate(resolve));
  };
  click("Send invitation");
  assert.match(collectText(render()), /Sending invitation/);
  assert.doesNotMatch(collectText(render()), /failed|Retry email/);
  await finish(409, { status: "sending" });
  click("Check delivery");
  await finish(502, { error: "Delivery unconfirmed" });
  click("Retry email");
  await finish(200, { status: "sent" });
  assert.match(collectText(render()), /Staff invitation email sent/);
  assert.ok(requests[0]);
  assert.deepEqual(requests, Array(3).fill(requests[0]));
});

test("SharedModalBackdrop sets dialog role, aria-modal, and tabIndex=-1 for focus", () => {
  const { SharedModalBackdrop } = loadModule("../app/components/shared/BentoShell.tsx", {
    react: {
      useState: initial => [initial, () => {}],
      useRef: initial => ({ current: initial }),
      useEffect: () => {},
    },
    "react-dom": { flushSync: fn => fn() },
    "lucide-react": new Proxy({}, { get: () => "icon" }),
  });

  const tree = SharedModalBackdrop({
    title: "Confirm enrolment",
    subtitle: "Anaya Nair",
    onClose: () => {},
    children: "Body",
  });

  assert.equal(tree.type, "dialog");
  assert.equal(tree.props.role, "dialog");
  assert.equal(tree.props["aria-modal"], "true");
  assert.equal(tree.props["aria-label"], "Confirm enrolment");
  assert.equal(tree.props.children.props.tabIndex, -1);
});

test("edited forms guard Escape, backdrop, close, Cancel and reload until reverted or discarded", t => {
  const listeners = {};
  let discard = false, prompts = 0, closes = 0;
  const previous = globalThis.window;
  globalThis.window = {
    addEventListener(name, fn) { listeners[name] = fn; },
    removeEventListener(name) { delete listeners[name]; },
    confirm() { prompts++; return discard; },
  };
  t.after(() => {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  });
  const refs = [], effects = [];
  let index;
  const { SharedModalBackdrop } = loadModule("../app/components/shared/BentoShell.tsx", {
    react: {
      useRef(value) { return refs[index++] ??= { current: value }; },
      useEffect(fn) { effects.push(fn); },
    },
    "react-dom": { flushSync: fn => fn() },
    "lucide-react": new Proxy({}, { get: () => "icon" }),
  });
  const render = (busy = false) => {
    index = 0;
    return SharedModalBackdrop({ title: "Review", protectEdits: true, busy, onClose() { closes++; } });
  };
  const fields = [{ type: "textarea", value: "Original" }, { type: "checkbox", checked: true }];
  const tree = render();
  tree.props.children.props.ref.current = { focus() {}, querySelectorAll: () => fields };
  const cleanup = effects.map(fn => fn());
  const escape = () => listeners.keydown({ key: "Escape", preventDefault() {}, stopPropagation() {} });
  const backdrop = {};
  fields[0].value = "Changed";
  let cancelPrevented = false;
  tree.props.onCancel({ preventDefault() { cancelPrevented = true; } });
  assert.equal(cancelPrevented, true);
  assert.equal(prompts, 1);
  assert.equal(closes, 0);
  prompts = 0;
  escape();
  tree.props.onClick({ target: backdrop, currentTarget: backdrop });
  findElement(tree, n => n.props["aria-label"] === "Close").props.onClick();
  let prevented = 0;
  tree.props.onReset({ preventDefault() { prevented++; } });
  listeners.beforeunload({ preventDefault() { prevented++; } });
  assert.equal(prevented, 2);
  assert.equal(prompts, 4);
  assert.equal(closes, 0);
  render(true);
  escape();
  assert.equal(prompts, 4);
  render();
  fields[0].value = "Original";
  listeners.beforeunload({ preventDefault: assert.fail });
  escape();
  assert.equal(closes, 1);
  assert.equal(prompts, 4);
  fields[1].checked = false;
  discard = true;
  escape();
  assert.equal(prompts, 5);
  assert.equal(closes, 2);
  cleanup.forEach(fn => fn());
  assert.deepEqual(listeners, {});
});

test("LiveAcademicWorkspace distinguishes invite acceptance and staff membership labels", () => {
  const { LiveAcademicWorkspace } = loadModule("../app/components/shared/LiveAcademicWorkspace.tsx", {
    react: {
      useState: initial => [initial, () => {}],
    },
    "./BentoShell": { SharedModalBackdrop: "modal" },
  });

  const tree = LiveAcademicWorkspace({
    view: "classes",
    isAdmin: true,
    staffId: "admin-1",
    onRefresh: () => {},
    result: {
      status: "ready",
      data: {
        year: { id: "y1", name: "2026-2027", start_date: "2026-06-01", end_date: "2027-04-30", is_current: true },
        classes: [],
        staff: [],
      },
    },
    adminManagement: {
      status: "ready",
      data: {
        years: [],
        classes: [],
        assignments: [],
        enrollments: [],
        students: [],
        staff: [
          { id: "s1", full_name: "Ms. Meera", title: "Teacher", staff_role: "teacher", is_active: true, email: "m@example.com", user_id: "u1" },
          { id: "s2", full_name: "Mr. Ravi", title: "Teacher", staff_role: "teacher", is_active: false, email: "r@example.com", user_id: null },
        ],
        staffInvitations: [
          { id: "inv1", staff_id: "s2", email: "r@example.com", status: "pending", expires_at: "2026-12-20T00:00:00Z", created_at: "2026-12-15T00:00:00Z" },
        ],
      },
    },
  });

  const text = collectText(tree).replace(/\s+/g, " ");
  assert.match(text, /Accepted · Auth linked/);
  assert.match(text, /Membership: Active/);
  assert.match(text, /Invitation pending · awaiting acceptance/);
  assert.match(text, /Membership: Inactive/);
});

test("LiveMessagesWorkspace isolates drafts across threads and keeps retry IDs until successful submission", async () => {
  let stateVals = {
    threads: [{ id: "th-1", school_id: "s1", enrollment_id: "e1", pupil_name: "Anaya", counterpart: "Ms. Meera", last_message_at: "2026-12-17T00:00:00Z" }],
    contacts: [],
    selected: "th-1",
    contact: "",
    messages: [],
    loadedThread: "th-1",
    opening: false,
    sentThread: "",
    error: "",
    loaded: true,
    epoch: 0,
  };
  stateVals.threads.push({ id: "th-2", school_id: "s1", enrollment_id: "e2", counterpart: "Second" });
  const keys = Object.keys(stateVals);
  let idx = 0;
  let drafts = {};
  const setDrafts = update => { drafts = update(drafts); };
  const calls = [];
  let failFirst = true;

  const { LiveMessagesWorkspace } = loadModule("../app/components/shared/LiveMessagesWorkspace.tsx", {
    react: {
      useRef: current => ({ current }),
      useState: () => {
        const key = keys[idx++];
        return [stateVals[key], next => {
          stateVals = { ...stateVals, [key]: typeof next === "function" ? next(stateVals[key]) : next };
        }];
      },
      useEffect: () => {},
    },
    "../../../lib/supabase/client": {
      createSupabaseBrowserClient: () => ({
        rpc: async (name, args) => {
          calls.push({ name, args });
          if (failFirst) {
            failFirst = false;
            return { data: null, error: new Error("Network drop") };
          }
          return { data: "msg-new", error: null };
        },
      }),
    },
  });

  const render = () => {
    idx = 0;
    return LiveMessagesWorkspace({ draftState: [drafts, setDrafts] });
  };
  const find = (node, match) => {
    if (Array.isArray(node)) return node.map(c => find(c, match)).find(Boolean);
    if (!node?.props) return undefined;
    return match(node) ? node : find(node.props.children, match);
  };

  const input = () => find(render(), n => n.type === "textarea").props;
  const switchThread = () => find(render(), n => n.props["aria-pressed"] === false).props.onClick();
  input().onChange({ target: { value: "Hello teacher" } });
  const form = find(render(), n => n.type === "form");
  await Promise.all([form.props.onSubmit({ preventDefault() {} }), form.props.onSubmit({ preventDefault() {} })]);
  assert.equal(calls.length, 1);

  const failedTree = render();
  assert.equal(input().value, "Hello teacher");
  assert.equal(drafts["th-1"].state, "failed");
  assert.match(collectText(failedTree), /Retry/);
  switchThread();
  assert.equal(input().value, "");
  assert.doesNotMatch(collectText(render()), /Retry/);
  input().onChange({ target: { value: "Second message" } });
  switchThread();
  assert.equal(input().value, "Hello teacher");
  assert.match(collectText(render()), /Retry/);

  const retryForm = find(render(), n => n.type === "form");
  await retryForm.props.onSubmit({ preventDefault: () => {} });

  const sentTree = render();
  assert.equal(calls.length, 2);
  assert.equal(calls[0].args.p_request_id, calls[1].args.p_request_id);
  assert.equal(input().value, "");
  assert.equal(drafts["th-1"], undefined);
  assert.equal(drafts["th-2"].text, "Second message");
  assert.match(collectText(sentTree), /Message sent/);
  assert.doesNotMatch(collectText(sentTree), /Delivered/);
  stateVals.loadedThread = "th-1";
  stateVals.messages = [{ id: "msg-new", sender_role: "teacher", body: "Hello", created_at: "2026-12-17T00:00:00Z" }];
  assert.match(collectText(render()), /· Sent/);
  stateVals.messages[0].delivered_at = "2026-12-17T00:00:01Z";
  assert.match(collectText(render()), /· Delivered/);
  switchThread();
  assert.equal(input().value, "Second message");
  input().onChange({ target: { value: "" } });
  assert.deepEqual(drafts, {});
});
