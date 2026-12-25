"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { removeUnreferenced } = require("../attachment-cleanup-runner");
const { selectCandidates } = require("../attachment-cleanup-policy");

function dependencies(overrides = {}) {
  const state = { userId: "user-a", references: [], removed: [] };
  return {
    state,
    deps: {
      getUserId: () => state.userId,
      getReferencedPaths: async () => state.references,
      removePaths: async paths => { state.removed.push(...paths); },
      selectCandidates,
      ...overrides
    }
  };
}

test("account switch during reference lookup prevents every Storage deletion", async () => {
  const setup = dependencies({
    getReferencedPaths: async () => {
      setup.state.userId = "user-b";
      return [];
    }
  });

  await assert.rejects(
    removeUnreferenced(["user-a/chat/file.pdf"], "user-a", setup.deps),
    /changed while checking/
  );
  assert.deepEqual(setup.state.removed, []);
});

test("Storage removal failures propagate instead of reporting successful cleanup", async () => {
  const setup = dependencies({
    removePaths: async () => { throw new Error("storage unavailable"); }
  });

  await assert.rejects(
    removeUnreferenced(["user-a/chat/file.pdf"], "user-a", setup.deps),
    /storage unavailable/
  );
});

test("shared and foreign paths are retained and only safe owned paths are removed", async () => {
  const setup = dependencies();
  setup.state.references = ["user-a/chat/shared.pdf"];

  const result = await removeUnreferenced([
    "user-a/chat/shared.pdf",
    "user-a/chat/orphan.pdf",
    "user-b/chat/foreign.pdf"
  ], "user-a", setup.deps);

  assert.deepEqual(result, {
    removed: ["user-a/chat/orphan.pdf"],
    retained: ["user-a/chat/shared.pdf", "user-b/chat/foreign.pdf"]
  });
  assert.deepEqual(setup.state.removed, ["user-a/chat/orphan.pdf"]);
});

test("an initially mismatched account prevents reference lookup and deletion", async () => {
  const setup = dependencies();
  setup.state.userId = "user-b";
  let lookups = 0;
  setup.deps.getReferencedPaths = async () => { lookups++; return []; };

  await assert.rejects(
    removeUnreferenced(["user-a/chat/file.pdf"], "user-a", setup.deps),
    /changed before/
  );
  assert.equal(lookups, 0);
  assert.deepEqual(setup.state.removed, []);
});

test("no removable paths does not call Storage removal", async () => {
  const setup = dependencies();
  setup.state.references = ["user-a/chat/shared.pdf"];

  const result = await removeUnreferenced(
    ["user-a/chat/shared.pdf"], "user-a", setup.deps
  );

  assert.deepEqual(result.removed, []);
  assert.deepEqual(setup.state.removed, []);
});

test("account switch during candidate selection is caught before Storage deletion", async () => {
  const setup = dependencies({
    selectCandidates: (...args) => {
      const selection = selectCandidates(...args);
      setup.state.userId = "user-b";
      return selection;
    }
  });

  await assert.rejects(
    removeUnreferenced(["user-a/chat/file.pdf"], "user-a", setup.deps),
    /changed before deleting/
  );
  assert.deepEqual(setup.state.removed, []);
});

test("reference lookup failure prevents Storage deletion", async () => {
  const setup = dependencies({
    getReferencedPaths: async () => {
      throw new Error("reference scan failed");
    }
  });

  await assert.rejects(
    removeUnreferenced(["user-a/chat/file.pdf"], "user-a", setup.deps),
    /reference scan failed/
  );
  assert.deepEqual(setup.state.removed, []);
});
