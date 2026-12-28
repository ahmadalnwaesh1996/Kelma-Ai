"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSearchUsageRecord, emitSearchUsage } = require("../search-usage-record");

const requestId = "7a9d2c11-3f4e-4a5b-9c1d-123456789abc";

test("normalizes Tavily credits and freezes a privacy-safe usage record", () => {
  const record = createSearchUsageRecord({ provider: "tavily", requestId, status: "success", creditsUsed: "2", durationMs: 120, resultCount: 5 });
  assert.equal(record.creditsUsed, 2);
  assert.equal(record.costUsd, null);
  assert.ok(Object.isFrozen(record));
  assert.deepEqual(Object.keys(record).sort(), ["schemaVersion", "provider", "requestId", "attempt", "status", "creditsUsed", "costUsd", "durationMs", "resultCount", "occurredAt"].sort());
});

test("unknown and invalid usage values remain null, not zero", () => {
  const record = createSearchUsageRecord({ provider: "exa", requestId, status: "failed", costUsd: "invalid", durationMs: -1, resultCount: "NaN" });
  assert.equal(record.costUsd, null);
  assert.equal(record.durationMs, null);
  assert.equal(record.resultCount, null);
});

test("rejects invalid identifiers, providers, attempts, and statuses", () => {
  assert.throws(() => createSearchUsageRecord({ provider: "exa", requestId: "query text", status: "success" }));
  assert.throws(() => createSearchUsageRecord({ provider: "bing", requestId, status: "success" }));
  assert.throws(() => createSearchUsageRecord({ provider: "tavily", requestId, attempt: 0, status: "success" }));
  assert.throws(() => createSearchUsageRecord({ provider: "exa", requestId, status: "pending" }));
});

test("observer errors cannot escape the asynchronous telemetry boundary", async () => {
  const record = createSearchUsageRecord({ provider: "exa", requestId, status: "success" });
  assert.equal(emitSearchUsage(() => { throw new Error("observer failure"); }, record), true);
  assert.equal(emitSearchUsage(null, record), false);
  await new Promise(resolve => setImmediate(resolve));
});

test("records contain no query, URL, page content, or credential fields", () => {
  const record = createSearchUsageRecord({ provider: "tavily", requestId, status: "success" });
  const serialized = JSON.stringify(record);
  for (const forbidden of ["query", "url", "content", "apiKey", "authorization", "prompt"]) assert.equal(serialized.toLowerCase().includes(forbidden.toLowerCase()), false);
});
