"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSearchUsageRecord, emitSearchUsage, sanitizeSearchProviderUsage } = require("../search-usage-record");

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

test("sanitizes persisted provider usage and strips correlation IDs and unknown fields", () => {
  const sanitized = sanitizeSearchProviderUsage([{
    provider: "tavily",
    requestId: "7a9d2c11-3f4e-4a5b-9c1d-123456789abc",
    attempt: 2,
    status: "success",
    creditsUsed: 3,
    costUsd: "0.015",
    durationMs: 420,
    resultCount: 8,
    occurredAt: "2026-12-28T10:00:00.000Z",
    query: "private query",
    url: "https://private.example",
    pageText: "private page text",
    apiKey: "secret"
  }]);
  assert.deepEqual(sanitized, [{
    provider: "tavily", attempt: 2, status: "success",
    creditsUsed: 3, costUsd: 0.015, durationMs: 420,
    resultCount: 8, occurredAt: "2026-12-28T10:00:00.000Z"
  }]);
  assert.equal(JSON.stringify(sanitized).includes("private"), false);
  assert.equal(JSON.stringify(sanitized).includes("secret"), false);
});

test("caps persisted usage entries and keeps unknown numeric values null", () => {
  const sanitized = sanitizeSearchProviderUsage([
    { provider: "other", attempt: 0, status: "pending", creditsUsed: "NaN", costUsd: -1 },
    ...Array.from({ length: 305 }, () => ({ provider: "exa", attempt: 1, status: "success" }))
  ]);
  assert.equal(sanitized.length, 300);
  assert.equal(sanitized[0].provider, "unknown");
  assert.equal(sanitized[0].attempt, null);
  assert.equal(sanitized[0].status, "unknown");
  assert.equal(sanitized[0].creditsUsed, null);
  assert.equal(sanitized[0].costUsd, null);
});
