"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createLinkedAbortController } = require("../linked-abort-controller");

test("parent cancellation aborts the linked operation", () => {
  const parent = new AbortController();
  const linked = createLinkedAbortController(parent.signal, 1000);

  parent.abort();
  assert.equal(linked.controller.signal.aborted, true);
  linked.cleanup();
});

test("an already-aborted parent creates an already-aborted child", () => {
  const parent = new AbortController();
  parent.abort();

  const linked = createLinkedAbortController(parent.signal, 1000);
  assert.equal(linked.controller.signal.aborted, true);
  linked.cleanup();
});

test("the local timeout aborts the linked operation", async () => {
  const linked = createLinkedAbortController(undefined, 10);
  await new Promise(resolve => setTimeout(resolve, 25));

  assert.equal(linked.controller.signal.aborted, true);
  linked.cleanup();
});

test("cleanup clears the local timeout", async () => {
  const linked = createLinkedAbortController(undefined, 20);
  linked.cleanup();
  await new Promise(resolve => setTimeout(resolve, 35));

  assert.equal(linked.controller.signal.aborted, false);
});
