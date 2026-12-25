"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { selectCandidates } = require("../attachment-cleanup-policy");

test("shared attachment paths are retained while unreferenced owned paths are removable", () => {
  const result = selectCandidates(
    ["user-a/chat-1/shared.pdf", "user-a/chat-1/old.pdf"],
    "user-a",
    ["user-a/chat-1/shared.pdf"]
  );

  assert.deepEqual(result, {
    removable: ["user-a/chat-1/old.pdf"],
    retained: ["user-a/chat-1/shared.pdf"]
  });
});

test("paths outside the captured account namespace are never selected for removal", () => {
  const result = selectCandidates(
    ["user-b/chat-2/private.pdf", "user-a/chat-1/old.pdf"],
    "user-a",
    []
  );

  assert.deepEqual(result, {
    removable: ["user-a/chat-1/old.pdf"],
    retained: ["user-b/chat-2/private.pdf"]
  });
});

test("duplicate paths are evaluated and returned only once", () => {
  const result = selectCandidates(
    ["user-a/chat-1/old.pdf", "user-a/chat-1/old.pdf"],
    "user-a",
    []
  );

  assert.deepEqual(result, {
    removable: ["user-a/chat-1/old.pdf"],
    retained: []
  });
});

test("a missing owner identity is rejected", () => {
  assert.throws(() => selectCandidates(["user-a/file.pdf"], "", []), /valid attachment owner/);
});
