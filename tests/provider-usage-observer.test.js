"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { emitProviderUsage } = require("../provider-usage-observer");
const { createProviderUsageRecord } = require("../provider-usage-record");

function makeRecord() {
  return createProviderUsageRecord({
    provider: "gemini",
    model: "gemini-3.5-flash-lite",
    requestId: "req_test",
    usage: { promptTokenCount: 12, candidatesTokenCount: 8, totalTokenCount: 20 }
  });
}

test("schedules a frozen sanitized record without waiting for the observer", async () => {
  let observed = null;
  const accepted = emitProviderUsage(record => { observed = record; }, makeRecord());
  assert.equal(accepted, true);
  assert.equal(observed, null);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(observed.totalTokens, 20);
  assert.equal(Object.isFrozen(observed), true);
});

test("isolates synchronous observer exceptions", async () => {
  assert.doesNotThrow(() => emitProviderUsage(() => { throw new Error("private failure"); }, makeRecord()));
  await new Promise(resolve => setImmediate(resolve));
});

test("isolates rejected asynchronous observer promises", async () => {
  assert.equal(emitProviderUsage(async () => { throw new Error("private failure"); }, makeRecord()), true);
  await new Promise(resolve => setImmediate(resolve));
});

test("rejects raw or mutable records and missing observers", () => {
  assert.equal(emitProviderUsage(null, makeRecord()), false);
  assert.equal(emitProviderUsage(() => {}, { schemaVersion: 1 }), false);
  assert.equal(emitProviderUsage(() => {}, Object.freeze({ schemaVersion: 2 })), false);
});
