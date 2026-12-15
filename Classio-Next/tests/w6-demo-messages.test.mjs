import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEMO_TEACHER_IDENTITY,
  SHARED_MESSAGES_EVENT,
  SHARED_MESSAGES_KEY,
  appendSharedMessage,
  clearSharedMessages,
  readSharedMessages,
  reconcileStudentMessages,
  reconcileTeacherThreadMessages,
  resolveTeacherReplyIdentity,
} from "../app/components/shared/shared-messages.ts";

function withMockWindow(fn) {
  const store = new Map();
  const events = [];
  const prevWindow = globalThis.window;
  const prevCustomEvent = globalThis.CustomEvent;

  globalThis.CustomEvent = class {
    constructor(type) {
      this.type = type;
    }
  };
  globalThis.window = {
    localStorage: {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
    dispatchEvent: (ev) => events.push(ev.type),
  };

  try {
    return fn({ store, events });
  } finally {
    globalThis.window = prevWindow;
    globalThis.CustomEvent = prevCustomEvent;
  }
}

test("clearSharedMessages clears storage and reconcile drops deleted shared messages on empty read", () => {
  withMockWindow(({ store, events }) => {
    const seedStudent = [{ id: "m-seed", teacherId: "meera", sender: "teacher", author: "Ms. Meera Joseph", text: "Hi", timestamp: "09:00" }];
    const seedTeacher = [{ id: "m1", sender: "parent", text: "Hello", time: "09:15" }];

    appendSharedMessage({
      id: "msg-1",
      threadId: "anaya",
      teacherId: "meera",
      sender: "student",
      author: "Anaya Nair",
      text: "Question",
      timestamp: "10:00",
    });
    assert.equal(readSharedMessages().length, 1);

    const syncedStudent = reconcileStudentMessages(seedStudent, seedStudent, readSharedMessages(), "anaya", (m) => m);
    const syncedTeacher = reconcileTeacherThreadMessages(seedTeacher, readSharedMessages(), "anaya", "meera", (m) => ({
      id: m.id,
      sender: "parent",
      text: m.text,
      time: m.timestamp,
    }));
    assert.equal(syncedStudent.length, 2);
    assert.equal(syncedTeacher.length, 2);

    clearSharedMessages();
    assert.equal(store.has(SHARED_MESSAGES_KEY), false);
    assert.equal(events.at(-1), SHARED_MESSAGES_EVENT);

    const afterResetStudent = reconcileStudentMessages(seedStudent, syncedStudent, readSharedMessages(), "anaya", (m) => m);
    const afterResetTeacher = reconcileTeacherThreadMessages(seedTeacher, readSharedMessages(), "anaya", "meera", (m) => ({
      id: m.id,
      sender: "parent",
      text: m.text,
      time: m.timestamp,
    }));
    assert.deepEqual(afterResetStudent, seedStudent);
    assert.deepEqual(afterResetTeacher, seedTeacher);
  });
});

test("reconcileTeacherThreadMessages isolates teacherId and resolveTeacherReplyIdentity keeps author and id paired", () => {
  const seedTeacher = [{ id: "m1", sender: "parent", text: "Seed", time: "09:15" }];
  const shared = [
    {
      id: "msg-rohan",
      threadId: "anaya",
      teacherId: "rohan",
      sender: "student",
      author: "Anaya Nair",
      text: "For Mr. Rohan",
      timestamp: "10:00",
    },
    {
      id: "msg-meera",
      threadId: "anaya",
      teacherId: "meera",
      sender: "student",
      author: "Anaya Nair",
      text: "For Ms. Meera",
      timestamp: "10:05",
    },
  ];

  const meeraMessages = reconcileTeacherThreadMessages(
    seedTeacher,
    shared,
    "anaya",
    DEMO_TEACHER_IDENTITY.id,
    (m) => ({ id: m.id, sender: "parent", text: m.text, time: m.timestamp }),
  );

  assert.deepEqual(meeraMessages.map((m) => m.id), ["m1", "msg-meera"]);
  assert.deepEqual(resolveTeacherReplyIdentity(DEMO_TEACHER_IDENTITY.id), {
    teacherId: "meera",
    author: "Ms. Meera Joseph",
  });
});
