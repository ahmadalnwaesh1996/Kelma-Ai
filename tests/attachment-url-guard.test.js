"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { create } = require("../attachment-url-guard");

test("a session change invalidates work started under the previous generation", () => {
  const guard = create();
  const oldRequest = guard.generation();

  assert.equal(guard.isCurrent(oldRequest), true);
  guard.advance();

  assert.equal(guard.isCurrent(oldRequest), false);
  assert.equal(guard.isCurrent(guard.generation()), true);
});

test("a late asynchronous result cannot be accepted after cache invalidation", async () => {
  const guard = create();
  const requestGeneration = guard.generation();
  let resolveRequest;
  const pending = new Promise(resolve => { resolveRequest = resolve; });

  guard.advance();
  resolveRequest("old-account-signed-url");
  const result = await pending;

  assert.equal(guard.isCurrent(requestGeneration) ? result : null, null);
});

test("cached URL expiry is shorter than the signed URL lifetime", () => {
  let now = 1_000_000;
  const guard = create({ now: () => now });
  const expiresAt = guard.expiresAt(3600, 60_000);

  assert.equal(expiresAt, now + 3_540_000);
  now += 3_540_001;
  assert.ok(now > expiresAt);
});

test("expiry keeps a minimum one-second cache window for very short TTLs", () => {
  const guard = create({ now: () => 500 });
  assert.equal(guard.expiresAt(0.1, 60_000), 1500);
});

test("invalid signed URL lifetimes are rejected", () => {
  const guard = create();
  assert.throws(() => guard.expiresAt(0), /positive number/);
  assert.throws(() => guard.expiresAt(Number.NaN), /positive number/);
});
