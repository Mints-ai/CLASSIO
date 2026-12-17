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

  assert.equal(tree.props.role, "dialog");
  assert.equal(tree.props["aria-modal"], "true");
  assert.equal(tree.props["aria-label"], "Confirm enrolment");
  assert.equal(tree.props.children.props.tabIndex, -1);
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

test("LiveMessagesWorkspace shows Retry on failed send, preserves draft and idempotency key, then confirms delivery", async () => {
  let stateVals = {
    threads: [{ id: "th-1", school_id: "s1", enrollment_id: "e1", pupil_name: "Anaya", counterpart: "Ms. Meera", last_message_at: "2026-12-17T00:00:00Z" }],
    contacts: [],
    selected: "th-1",
    contact: "",
    messages: [],
    loadedThread: "th-1",
    draft: "Hello teacher",
    busy: false,
    sendState: "idle",
    error: "",
    loaded: true,
    epoch: 0,
  };
  const keys = Object.keys(stateVals);
  let idx = 0;
  const attemptRef = { current: null };
  const calls = [];
  let failFirst = true;

  const { LiveMessagesWorkspace } = loadModule("../app/components/shared/LiveMessagesWorkspace.tsx", {
    react: {
      useState: () => {
        const key = keys[idx++];
        return [stateVals[key], next => {
          stateVals = { ...stateVals, [key]: typeof next === "function" ? next(stateVals[key]) : next };
        }];
      },
      useEffect: () => {},
      useRef: () => attemptRef,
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
    return LiveMessagesWorkspace({});
  };
  const find = (node, match) => {
    if (Array.isArray(node)) return node.map(c => find(c, match)).find(Boolean);
    if (!node?.props) return undefined;
    return match(node) ? node : find(node.props.children, match);
  };

  const form = find(render(), n => n.type === "form");
  await form.props.onSubmit({ preventDefault: () => {} });

  const failedTree = render();
  assert.equal(stateVals.draft, "Hello teacher");
  assert.equal(stateVals.sendState, "failed");
  assert.match(collectText(failedTree), /Retry/);

  const retryForm = find(failedTree, n => n.type === "form");
  await retryForm.props.onSubmit({ preventDefault: () => {} });

  const sentTree = render();
  assert.equal(calls.length, 2);
  assert.equal(calls[0].args.p_request_id, calls[1].args.p_request_id);
  assert.equal(stateVals.draft, "");
  assert.equal(stateVals.sendState, "sent");
  assert.match(collectText(sentTree), /Message delivered/);
});
