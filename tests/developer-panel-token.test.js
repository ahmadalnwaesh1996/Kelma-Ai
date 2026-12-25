const test = require("node:test");
const assert = require("node:assert/strict");
const { DeveloperPanelTokenStore } = require("../developer-panel-token");

test("developer panel token is valid for its owner and activity refreshes idle expiry", () => {
  let now = 1000;
  const store = new DeveloperPanelTokenStore({ idleTtlMs: 100, absoluteTtlMs: 500, now: () => now });
  const token = store.create("user-1");

  now += 80;
  assert.equal(store.verify(token, "user-1"), true);

  now += 80;
  assert.equal(store.verify(token, "user-1"), true);
});

test("developer panel token expires after 30 minutes of inactivity", () => {
  let now = 1000;
  const store = new DeveloperPanelTokenStore({ idleTtlMs: 100, absoluteTtlMs: 500, now: () => now });
  const token = store.create("user-1");

  now += 100;
  assert.equal(store.verify(token, "user-1"), false);
  assert.equal(store.tokens.has(token), false);
});

test("developer panel token expires at its absolute lifetime despite activity", () => {
  let now = 1000;
  const store = new DeveloperPanelTokenStore({ idleTtlMs: 90, absoluteTtlMs: 200, now: () => now });
  const token = store.create("user-1");

  now += 80;
  assert.equal(store.verify(token, "user-1"), true);
  now += 80;
  assert.equal(store.verify(token, "user-1"), true);
  now += 40;
  assert.equal(store.verify(token, "user-1"), false);
});

test("a different user cannot use or refresh another user's token", () => {
  let now = 1000;
  const store = new DeveloperPanelTokenStore({ idleTtlMs: 100, absoluteTtlMs: 500, now: () => now });
  const token = store.create("user-1");

  now += 50;
  assert.equal(store.verify(token, "user-2"), false);
  now += 50;
  assert.equal(store.verify(token, "user-1"), false);
});

test("locking revokes the token immediately", () => {
  const store = new DeveloperPanelTokenStore();
  const token = store.create("user-1");

  assert.equal(store.revoke(token), true);
  assert.equal(store.verify(token, "user-1"), false);
});

test("token store removes expired entries and caps active entries", () => {
  let now = 1000;
  const store = new DeveloperPanelTokenStore({ idleTtlMs: 100, absoluteTtlMs: 500, maxEntries: 2, now: () => now });
  const first = store.create("user-1");
  now += 1;
  const second = store.create("user-2");
  now += 1;
  const third = store.create("user-3");

  assert.equal(store.tokens.size, 2);
  assert.equal(store.verify(first, "user-1"), false);
  assert.equal(store.verify(second, "user-2"), true);
  assert.equal(store.verify(third, "user-3"), true);
});
