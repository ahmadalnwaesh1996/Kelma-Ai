"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { parseApiKeys, createApiKeyRotator } = require("../api-key-rotation");

test("parses comma, semicolon, and newline-separated keys without duplicates", () => {
  assert.deepEqual(parseApiKeys("first, second;third" + String.fromCharCode(10) + "fourth", "first"), [
    "first", "second", "third", "fourth"
  ]);
});

test("rotates to the next configured key after quota or authentication failures", async () => {
  const rotator = createApiKeyRotator();
  const used = [];
  const result = await rotator.run(["bad", "good"], async key => {
    used.push(key);
    if (key === "bad") {
      const error = new Error("quota exceeded");
      error.status = 429;
      throw error;
    }
    return "ok";
  });
  assert.equal(result, "ok");
  assert.deepEqual(used, ["bad", "good"]);
});

test("does not rotate on unrelated client or transient errors", async () => {
  const rotator = createApiKeyRotator();
  const used = [];
  await assert.rejects(rotator.run(["one", "two"], async key => {
    used.push(key);
    const error = new Error("invalid request body");
    error.status = 400;
    throw error;
  }), /invalid request body/);
  assert.deepEqual(used, ["one"]);
});

test("tries a cooling-down key again after the cooldown expires", async () => {
  let now = 1000;
  const rotator = createApiKeyRotator({ cooldownMs: 50, now: () => now });
  await assert.rejects(rotator.run(["one"], async () => {
    const error = new Error("rate limit");
    error.status = 429;
    throw error;
  }));
  now += 51;
  assert.equal(await rotator.run(["one"], async key => key), "one");
});

test("rotates when a provider reports exhausted credits", async () => {
  const rotator = createApiKeyRotator();
  const used = [];
  const result = await rotator.run(["empty", "available"], async key => {
    used.push(key);
    if (key === "empty") {
      const error = new Error("payment required");
      error.status = 402;
      throw error;
    }
    return "ok";
  });
  assert.equal(result, "ok");
  assert.deepEqual(used, ["empty", "available"]);
});
