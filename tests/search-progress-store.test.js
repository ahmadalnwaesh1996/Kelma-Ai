"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { SearchProgressStore } = require("../search-progress-store");

test("authenticated search progress is visible only to its owner", () => {
  const store = new SearchProgressStore();
  store.set("search-owner-123456", { stage: "searching", received: 2 }, "user-a");

  assert.deepEqual(
    store.getForOwner("search-owner-123456", "user-a"),
    { stage: "searching", received: 2 }
  );
  assert.equal(store.getForOwner("search-owner-123456", "user-b"), null);
  assert.equal(store.getForOwner("search-owner-123456", null), null);
});

test("guest search progress remains isolated from authenticated accounts", () => {
  const store = new SearchProgressStore();
  store.set("search-guest-123456", { stage: "searching" }, null);

  assert.deepEqual(store.getForOwner("search-guest-123456", null), { stage: "searching" });
  assert.equal(store.getForOwner("search-guest-123456", "user-a"), null);
});

test("progress updates preserve the original owner and hide internal metadata", () => {
  const store = new SearchProgressStore();
  store.set("search-update-123456", { stage: "searching" }, "user-a");
  store.set("search-update-123456", { stage: "validating", received: 8 });

  assert.deepEqual(
    store.getForOwner("search-update-123456", "user-a"),
    { stage: "validating", received: 8 }
  );
  assert.equal(store.getForOwner("search-update-123456", "user-b"), null);
});

test("an existing search ID cannot be reassigned to another owner", () => {
  const store = new SearchProgressStore();
  store.set("search-reassign-123456", { stage: "searching" }, "user-a");

  assert.equal(store.set("search-reassign-123456", { stage: "hijacked" }, "user-b"), false);
  assert.equal(store.set("search-reassign-123456", { stage: "guest" }, null), false);
  assert.deepEqual(
    store.getForOwner("search-reassign-123456", "user-a"),
    { stage: "searching" }
  );
  assert.equal(store.getForOwner("search-reassign-123456", "user-b"), null);
  assert.equal(store.getForOwner("search-reassign-123456", null), null);
});

test("expired entries are removed and capacity remains bounded", () => {
  let now = 1000;
  const store = new SearchProgressStore({ ttlMs: 100, maxEntries: 2, now: () => now });
  store.set("search-expire-123456", { stage: "searching" }, "user-a");
  now = 1200;
  assert.equal(store.getForOwner("search-expire-123456", "user-a"), null);

  store.set("search-capacity-123456", { stage: "one" }, "user-a");
  now++;
  store.set("search-capacity-234567", { stage: "two" }, "user-b");
  now++;
  store.set("search-capacity-345678", { stage: "three" }, "user-c");
  assert.equal(store.size, 2);
  assert.equal(store.getForOwner("search-capacity-123456", "user-a"), null);
  assert.deepEqual(store.getForOwner("search-capacity-345678", "user-c"), { stage: "three" });
});
