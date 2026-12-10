import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { transformSync } from "next/dist/build/swc/index.js";

const require = createRequire(import.meta.url);

function loadLearningWorkspace(dbFactory, initialPosts = []) {
  const { code } = transformSync(
    readFileSync(new URL("../app/components/shared/LiveLearningWorkspace.tsx", import.meta.url), "utf8"),
    {
      filename: "../app/components/shared/LiveLearningWorkspace.tsx",
      jsc: {
        parser: { syntax: "typescript", tsx: true },
        transform: { react: { runtime: "automatic" } },
      },
      module: { type: "commonjs" },
    },
  );
  const errors = [];
  let stateIndex = 0;
  const react = {
    useState: initial => {
      const value = stateIndex++ === 0 ? initialPosts : (typeof initial === "function" ? initial() : initial);
      return [value, next => {
        if (typeof next === "string" && next) errors.push(next);
      }];
    },
    useEffect: () => {},
  };
  const exports = {};
  const modules = {
    react,
    "../../../lib/supabase/client": { createSupabaseBrowserClient: dbFactory },
    "./BentoShell": { SharedModalBackdrop: "test-modal" },
  };
  new Function("require", "exports", code)(name => modules[name] ?? require(name), exports);
  return { exports, errors };
}

function findElement(node, match) {
  if (Array.isArray(node)) return node.map(child => findElement(child, match)).find(Boolean);
  if (!node?.props) return undefined;
  return match(node) ? node : findElement(node.props.children, match);
}

test("LiveLearningWorkspace rejects invalid MIME or oversized files before registering", async () => {
  let rpcCalls = 0;
  const { exports, errors } = loadLearningWorkspace(() => ({
    rpc: async () => { rpcCalls++; return { data: [], error: null }; },
  }));

  const filesTree = exports.LearningFiles({
    schoolId: "aaaaaaaa-0000-0000-0000-000000000001",
    postId: "p1",
    editable: true,
  });
  const input = findElement(filesTree, node => node.type === "input" && node.props.type === "file");

  input.props.onChange({ target: { files: [{ name: "bad.exe", type: "application/x-msdownload", size: 500 }], value: "x" } });
  input.props.onChange({ target: { files: [{ name: "huge.pdf", type: "application/pdf", size: 30_000_000 }], value: "x" } });

  assert.equal(rpcCalls, 0);
  assert.deepEqual(errors, [
    "Choose a PDF, MP4 or WebM file up to 25 MB.",
    "Choose a PDF, MP4 or WebM file up to 25 MB.",
  ]);
});

test("LiveLearningWorkspace cancels pending attachment if Storage upload fails", async () => {
  const rpcCalls = [];
  const { exports } = loadLearningWorkspace(() => ({
    rpc: async (name, args) => {
      rpcCalls.push({ name, args });
      if (name === "register_learning_attachment") {
        return { data: [{ id: "att-1", object_path: "s1/p1/att-1.pdf" }], error: null };
      }
      if (name === "cancel_learning_attachment") {
        return { data: true, error: null };
      }
      return { data: null, error: null };
    },
    storage: {
      from: () => ({
        upload: async () => ({ data: null, error: new Error("Network drop") }),
      }),
    },
  }));

  const filesTree = exports.LearningFiles({
    schoolId: "aaaaaaaa-0000-0000-0000-000000000001",
    postId: "p1",
    editable: true,
  });
  const input = findElement(filesTree, node => node.type === "input" && node.props.type === "file");

  input.props.onChange({ target: { files: [{ name: "notes.pdf", type: "application/pdf", size: 1024 }], value: "x" } });
  await new Promise(resolve => setImmediate(resolve));

  assert.deepEqual(rpcCalls.map(c => c.name), [
    "register_learning_attachment",
    "cancel_learning_attachment",
  ]);
  assert.equal(rpcCalls[1].args.p_attachment_id, "att-1");
});
