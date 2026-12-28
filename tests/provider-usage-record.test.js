"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createProviderUsageRecord } = require("../provider-usage-record");

test("normalizes Gemini usage metadata without copying response content", () => {
  const record = createProviderUsageRecord({
    provider: "gemini",
    model: "gemini-3.5-flash-lite",
    requestId: "req_123",
    usage: {
      promptTokenCount: 120,
      candidatesTokenCount: 45,
      totalTokenCount: 165,
      prompt: "PRIVATE PROMPT",
      completion: "PRIVATE ANSWER",
      apiKey: "secret"
    },
    durationMs: 250
  });

  assert.equal(record.inputTokens, 120);
  assert.equal(record.outputTokens, 45);
  assert.equal(record.totalTokens, 165);
  assert.equal(record.costUsd, null);
  assert.equal(JSON.stringify(record).includes("PRIVATE"), false);
  assert.equal(JSON.stringify(record).includes("secret"), false);
  assert.deepEqual(Object.keys(record).sort(), [
    "attempt", "costUsd", "durationMs", "inputTokens", "isFallback",
    "model", "occurredAt", "outputTokens", "provider", "requestId",
    "schemaVersion", "status", "totalTokens"
  ].sort());
});

test("normalizes Groq token counts and records fallback attempts", () => {
  const record = createProviderUsageRecord({
    provider: "groq",
    model: "openai/gpt-oss-20b",
    requestId: "req_456",
    usage: { prompt_tokens: 30, completion_tokens: 20, total_tokens: 50 },
    attempt: 2,
    isFallback: true
  });

  assert.equal(record.inputTokens, 30);
  assert.equal(record.outputTokens, 20);
  assert.equal(record.totalTokens, 50);
  assert.equal(record.attempt, 2);
  assert.equal(record.isFallback, true);
});

test("preserves OpenRouter reported cost only when it is a valid finite number", () => {
  const record = createProviderUsageRecord({
    provider: "openrouter",
    model: "openrouter/free",
    requestId: "req_789",
    usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15, cost: 0.0000123456 }
  });
  assert.equal(record.costUsd, 0.00001235);

  const invalidCost = createProviderUsageRecord({
    provider: "openrouter",
    model: "openrouter/free",
    requestId: "req_790",
    usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15, cost: "unknown" }
  });
  assert.equal(invalidCost.costUsd, null);
});

test("does not fabricate missing or invalid token counts", () => {
  const record = createProviderUsageRecord({
    provider: "groq",
    model: "model-x",
    requestId: "req_abc",
    usage: { prompt_tokens: -1, completion_tokens: "9", total_tokens: 0 }
  });
  assert.equal(record.inputTokens, null);
  assert.equal(record.outputTokens, null);
  assert.equal(record.totalTokens, 0);
});

test("rejects unsupported providers, invalid attempts, and unsafe statuses", () => {
  assert.throws(() => createProviderUsageRecord({ provider: "exa", usage: {} }), /Unsupported/);
  assert.throws(() => createProviderUsageRecord({ provider: "gemini", usage: {}, attempt: 0 }), /attempt/);
  assert.throws(() => createProviderUsageRecord({ provider: "gemini", usage: {}, status: "prompt" }), /status/);
});

test("never places free-form identifiers or invalid timestamps into the record", () => {
  const record = createProviderUsageRecord({
    provider: "gemini",
    model: "model with spaces",
    requestId: "private user email@example.com",
    usage: {},
    occurredAt: "not-a-date"
  });
  assert.equal(record.model, null);
  assert.equal(record.requestId, null);
  assert.equal(record.occurredAt, null);
});
