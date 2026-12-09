import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { transformSync } from "next/dist/build/swc/index.js";
import { schoolAttendanceDate } from "../lib/academics/attendance-date.ts";

const require = createRequire(import.meta.url);
const date = "2026-12-09";
const academics = {
  status: "ready",
  data: {
    year: { id: "year" },
    classes: [
      {
        id: "own",
        name: "Class 4A",
        teachers: [{ primary: true }],
        pupils: [{ enrollmentId: "pupil-enrollment", full_name: "Synthetic Pupil", rollNumber: "3" }],
      },
      { id: "empty", name: "Class 4B", teachers: [], pupils: [] },
    ],
  },
};
const operations = { status: "ready", today: date, attendance: { "pupil-enrollment": "present" } };

function load(path, mocks) {
  const { code } = transformSync(readFileSync(new URL(path, import.meta.url), "utf8"), {
    jsc: { parser: { syntax: "typescript", tsx: path.endsWith(".tsx") }, transform: { react: { runtime: "automatic" } } },
    module: { type: "commonjs" },
  });
  const exports = {};
  new Function("require", "exports", code)((name) => mocks[name] ?? require(name), exports);
  return exports;
}

function registerFixture() {
  const state = [];
  let cursor,
    refreshCount = 0,
    today = date,
    fetchMock = async () => ({ ok: true, status: 200, json: async () => ({ version: 0, marks: {}, draft: null, corrections: [] }) });

  globalThis.fetch = (...args) => fetchMock(...args);

  const { LiveTeacherRegister } = load("../app/components/shared/LiveTeacherRegister.tsx", {
    react: {
      useState(initial) {
        const slot = cursor++;
        if (!(slot in state)) state[slot] = initial;
        return [
          state[slot],
          (value) => {
            state[slot] = typeof value === "function" ? value(state[slot]) : value;
          },
        ];
      },
      useEffect() {},
      useRef: (initial) => {
        const slot = cursor++;
        if (!(slot in state)) state[slot] = { current: initial };
        return state[slot];
      },
      useTransition: () => [false, (callback) => callback()],
    },
    "../../../lib/academics/attendance-date": { schoolAttendanceDate: () => today },
    "./TeacherRegister": { TeacherRegister: "shared-register" },
  });
  return {
    render(overrides = {}) {
      cursor = 0;
      return LiveTeacherRegister({
        academics,
        operations,
        schoolId: "school",
        signingOut: false,
        onRefresh: () => {
          refreshCount++;
        },
        ...overrides,
      }).props;
    },
    refreshes: () => refreshCount,
    setFetch: (value) => {
      fetchMock = value;
    },
    setSchoolDay: (value) => {
      today = value;
    },
  };
}

const buttonsRow = (view) => view.actions.props.children[1].props.children;
const saveButton = (view) => buttonsRow(view)[2].props;
const chooseDate = (view, value) => view.dateControl.props.children[1].props.onChange({ target: { value } });
const flushed = () => new Promise((resolve) => setImmediate(resolve));

test("the existing loader reads school-day attendance and returns only scoped roster marks", async () => {
  const { loadLiveOperations } = load("../lib/academics/live-operations.ts", {
    "./attendance-date": { schoolAttendanceDate: () => date },
    "../supabase/server": { createSupabaseServerClient: () => assert.fail("Unexpected hosted connection") },
  });
  const seen = [];
  const result = await loadLiveOperations({ role: "teacher", schoolId: "school", staffId: "teacher" }, academics, {
    from(table) {
      const query = {
        select: () => query,
        eq: (field, value) => {
          seen.push([table, field, value]);
          return query;
        },
        order: () => query,
        range: async () => ({
          error: null,
          data:
            table === "pupil_attendance"
              ? [
                  { enrollment_id: "pupil-enrollment", status: "absent" },
                  { enrollment_id: "unassigned-enrollment", status: "present" },
                ]
              : [],
        }),
      };
      return query;
    },
  });
  assert.equal(result.status, "ready");
  assert.equal(result.today, date);
  assert.deepEqual(result.attendance, { "pupil-enrollment": "absent" });
  assert.ok(seen.some(([table, field, value]) => table === "pupil_attendance" && field === "school_id" && value === "school"));
  assert.ok(seen.some(([table, field, value]) => table === "pupil_attendance" && field === "attendance_date" && value === date));
});

test("today's assigned roster is shown, with no rows for unsupported dates, empty rosters or load failures", () => {
  const fixture = registerFixture();
  const first = fixture.render();
  assert.deepEqual(
    first.classes.map((item) => item.id),
    ["own", "empty"]
  );
  assert.deepEqual(
    first.pupils.map(({ id, status }) => [id, status]),
    [["pupil-enrollment", "Present"]]
  );
  first.onStatusChange("unassigned-enrollment", "Absent");
  assert.equal(saveButton(fixture.render()).disabled, true);
  first.onStatusChange("pupil-enrollment", "Absent");
  assert.equal(saveButton(fixture.render()).disabled, false);
  first.onClassChange("empty");
  assert.deepEqual(fixture.render().pupils, []);
  assert.match(fixture.render().emptyMessage, /No active enrolled pupils/);
  first.onClassChange("own");
  chooseDate(fixture.render(), "2026-12-08");
  assert.deepEqual(fixture.render().pupils, []);
  assert.match(fixture.render().emptyMessage, /only for today/);
  assert.equal(saveButton(fixture.render()).disabled, true);
  const failed = fixture.render({ operations: { status: "unavailable" } });
  assert.deepEqual(failed.pupils, []);
  assert.match(failed.emptyMessage, /could not be loaded/);
  const unassigned = fixture.render({ academics: { status: "ready", data: { year: { id: "year" }, classes: [] } } });
  assert.match(unassigned.emptyMessage, /no assigned classes/);
});

test("save rejects duplicate clicks, calls /api/v1/attendance atomically, and waits for refresh", async () => {
  const fixture = registerFixture();
  let resolveSave;
  const calls = [];
  fixture.setFetch((url, init) => {
    calls.push({ url, body: JSON.parse(init.body) });
    return new Promise((resolve) => {
      resolveSave = resolve;
    });
  });
  fixture.render().onStatusChange("pupil-enrollment", "Absent");
  const before = fixture.render();
  assert.equal(before.pupils[0].status, "Present");
  assert.equal(before.draft.status, "Absent");
  saveButton(before).onClick();
  saveButton(before).onClick();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "/api/v1/attendance");
  assert.equal(calls[0].body.action, "save_register");
  assert.equal(calls[0].body.classId, "own");
  assert.deepEqual(calls[0].body.entries, [{ enrollment_id: "pupil-enrollment", status: "absent" }]);
  assert.equal(saveButton(fixture.render()).disabled, true);
  resolveSave({ ok: true, status: 200, json: async () => ({ ok: true, version: 1 }) });
  await flushed();
  assert.equal(fixture.refreshes(), 1);
  assert.equal(fixture.render().feedback.props.role, "status");
  assert.equal(fixture.render().pupils[0].status, "Present");
  const refreshed = fixture.render({ operations: { ...operations, attendance: { "pupil-enrollment": "absent" } } });
  assert.equal(refreshed.pupils[0].status, "Absent");
  assert.equal(refreshed.draft, null);
});

test("denial, version conflict, unconfirmed saves and school-date rollover retain/protect saved marks", async () => {
  const fixture = registerFixture();
  fixture.render().onStatusChange("pupil-enrollment", "Absent");
  for (const fetcher of [
    async () => ({ ok: false, status: 403, json: async () => ({ error: "Denied" }) }),
    async () => ({ ok: false, status: 409, json: async () => ({ error: "Conflict" }) }),
    async () => {
      throw Error("offline");
    },
  ]) {
    fixture.setFetch(fetcher);
    saveButton(fixture.render()).onClick();
    await flushed();
    const after = fixture.render();
    assert.equal(after.feedback.props.role, "alert");
    assert.equal(after.pupils[0].status, "Present");
    assert.equal(after.draft.status, "Absent");
    assert.equal(fixture.refreshes(), 0);
  }
  fixture.setSchoolDay("2026-12-10");
  fixture.setFetch(() => assert.fail("A stale date reached /api/v1/attendance"));
  saveButton(fixture.render()).onClick();
  assert.equal(fixture.render().draft, null);
  assert.match(fixture.render().feedback.props.children, /school date changed/);
  assert.equal(fixture.refreshes(), 1);
  assert.equal(schoolAttendanceDate(new Date("2026-12-09T18:30:00Z")), "2026-12-10");
});

test("register conflict retains draft at original version and locks save until explicitly reconciled or discarded", async () => {
  const fixture = registerFixture();
  const requests = [];
  fixture.setFetch(async (_url, init) => {
    const payload = JSON.parse(init.body);
    requests.push(payload);
    if (payload.action === "save_register" && requests.filter((r) => r.action === "save_register").length === 1) {
      return { ok: false, status: 409, json: async () => ({ error: "Conflict" }) };
    }
    if (payload.action === "reconcile_draft") {
      return { ok: true, status: 200, json: async () => ({ ok: true, reconciled: true }) };
    }
    return { ok: true, status: 200, json: async () => ({ ok: true, version: 1 }) };
  });

  fixture.render().onStatusChange("pupil-enrollment", "Absent");
  assert.equal(saveButton(fixture.render()).disabled, false);

  saveButton(fixture.render()).onClick();
  await flushed();

  const conflicted = fixture.render();
  assert.equal(conflicted.draft.status, "Absent");
  assert.equal(saveButton(conflicted).disabled, true);
  const banner = conflicted.actions.props.children[0].props.children[0];
  assert.equal(banner.props.role, "alert");
  const reconcileBtn = banner.props.children[2].props.children[0];
  reconcileBtn.props.onClick();
  await flushed();

  const reconciled = fixture.render();
  assert.equal(saveButton(reconciled).disabled, false);
  assert.ok(requests.some((r) => r.action === "save_draft" && r.baseVersion === 0));
  assert.ok(requests.some((r) => r.action === "reconcile_draft"));
});

test("refresh preserves newer unsaved local edits over stale saved draft and requires reconciliation after version bump", async () => {
  const twoPupilAcademics = {
    status: "ready",
    data: {
      year: { id: "year" },
      classes: [
        {
          id: "own",
          name: "Class 4A",
          teachers: [{ primary: true }],
          pupils: [
            { enrollmentId: "pupil-a", full_name: "Anaya", rollNumber: "1" },
            { enrollmentId: "pupil-b", full_name: "Kabir", rollNumber: "2" },
          ],
        },
      ],
    },
  };
  const twoPupilOps = {
    status: "ready",
    today: date,
    attendance: { "pupil-a": "present", "pupil-b": "present" },
  };

  const state = [];
  const ref = { current: false };
  const effects = [];
  let cursor;
  let refreshCount = 0;
  let serverPayload = {
    version: 0,
    marks: { "pupil-a": "present", "pupil-b": "present" },
    draft: {
      base_version: 0,
      updated_at: "2026-12-09T09:00:00Z",
      marks: [
        { enrollment_id: "pupil-a", status: "absent" },
        { enrollment_id: "pupil-b", status: "present" },
      ],
    },
    corrections: [],
  };
  const requests = [];

  globalThis.fetch = async (url, init) => {
    if (!init || init.method !== "POST") {
      return { ok: true, status: 200, json: async () => serverPayload };
    }
    const payload = JSON.parse(init.body);
    requests.push(payload);
    if (payload.action === "reconcile_draft") {
      serverPayload = {
        ...serverPayload,
        conflict: false,
        draft: {
          ...serverPayload.draft,
          base_version: payload.baseVersion,
          conflict: false,
          marks: payload.marks,
        },
      };
    }
    return { ok: true, status: 200, json: async () => ({ ok: true, reconciled: true }) };
  };

  const { LiveTeacherRegister } = load("../app/components/shared/LiveTeacherRegister.tsx", {
    react: {
      useState(initial) {
        const slot = cursor++;
        if (!(slot in state)) state[slot] = initial;
        return [
          state[slot],
          (value) => {
            state[slot] = typeof value === "function" ? value(state[slot]) : value;
          },
        ];
      },
      useEffect(fn, deps) {
        const idx = cursor++;
        const prev = state[idx];
        const changed = !prev || !deps || deps.some((d, i) => !Object.is(d, prev[i]));
        if (changed) {
          state[idx] = deps;
          effects.push(fn);
        }
      },
      useRef: (initial) => {
        const slot = cursor++;
        if (!(slot in state)) state[slot] = { current: initial };
        return state[slot];
      },
      useTransition: () => [false, (callback) => callback()],
    },
    "../../../lib/academics/attendance-date": { schoolAttendanceDate: () => date },
    "./TeacherRegister": { TeacherRegister: "shared-register" },
  });

  const renderAndFlush = async () => {
    cursor = 0;
    let out = LiveTeacherRegister({
      academics: twoPupilAcademics,
      operations: twoPupilOps,
      schoolId: "school",
      signingOut: false,
      onRefresh: () => {
        refreshCount++;
      },
    }).props;
    while (effects.length) {
      const fn = effects.shift();
      fn();
      await flushed();
      cursor = 0;
      out = LiveTeacherRegister({
        academics: twoPupilAcademics,
        operations: twoPupilOps,
        schoolId: "school",
        signingOut: false,
        onRefresh: () => {
          refreshCount++;
        },
      }).props;
    }
    return out;
  };

  // 1. Initial load hydrates saved v0 draft: Anaya=Absent, Kabir=Present
  const initial = await renderAndFlush();
  assert.equal(initial.draftMarks["pupil-a"], "Absent");
  assert.equal(initial.draftMarks["pupil-b"], "Present");

  // 2. Teacher makes newer unsaved local edit (Kabir -> Absent)
  initial.onStatusChange("pupil-b", "Absent");
  cursor = 0;
  const edited = LiveTeacherRegister({
    academics: twoPupilAcademics,
    operations: twoPupilOps,
    schoolId: "school",
    signingOut: false,
    onRefresh: () => {
      refreshCount++;
    },
  }).props;
  assert.equal(edited.draftMarks["pupil-a"], "Absent");
  assert.equal(edited.draftMarks["pupil-b"], "Absent");

  // 3. Refresh while server still holds old saved draft (only Anaya=Absent) -> newer Kabir=Absent edit MUST survive!
  buttonsRow(edited)[0].props.onClick();
  const afterSameVersionRefresh = await renderAndFlush();
  assert.equal(afterSameVersionRefresh.draftMarks["pupil-a"], "Absent");
  assert.equal(afterSameVersionRefresh.draftMarks["pupil-b"], "Absent");
  assert.equal(saveButton(afterSameVersionRefresh).disabled, false);

  // 4. Concurrent server update advances register to v1; Teacher refreshes -> conflict requires explicit reconciliation
  serverPayload = {
    ...serverPayload,
    version: 1,
    conflict: true,
    marks: { "pupil-a": "present", "pupil-b": "not_marked" },
    draft: { ...serverPayload.draft, conflict: true },
  };
  buttonsRow(afterSameVersionRefresh)[0].props.onClick();
  const afterConflictRefresh = await renderAndFlush();
  assert.equal(afterConflictRefresh.draftMarks["pupil-a"], "Absent");
  assert.equal(afterConflictRefresh.draftMarks["pupil-b"], "Absent");
  assert.equal(saveButton(afterConflictRefresh).disabled, true);

  const banner = afterConflictRefresh.actions.props.children[0].props.children[0];
  assert.equal(banner.props.role, "alert");
  await banner.props.children[2].props.children[0].props.onClick();
  await flushed();
  const afterReconcile = await renderAndFlush();

  assert.equal(saveButton(afterReconcile).disabled, false);
  const reconcileReq = requests.find((r) => r.action === "reconcile_draft");
  assert.ok(reconcileReq);
  assert.equal(reconcileReq.baseVersion, 1);
  assert.deepEqual(reconcileReq.marks, [
    { enrollment_id: "pupil-a", status: "absent" },
    { enrollment_id: "pupil-b", status: "absent" },
  ]);
});
