"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { clearAccountLocalData } = require("../account-local-cleanup");

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: key => data.has(key) ? data.get(key) : null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: key => data.delete(key),
    has: key => data.has(key),
    snapshot: () => Object.fromEntries(data)
  };
}

const userId = "123e4567-e89b-42d3-a456-426614174000";

test("clears only the deleted account's smart memory and associated guest import", () => {
  const local = memoryStorage({
    ["kelma_smart_memory:" + userId]: "private note",
    ["kelma_smart_memory_consent:" + userId]: "true",
    kelma_guest_pending_conversation: JSON.stringify({ ownerUserId: userId, messages: [{ role: "user", content: "private" }] }),
    kelma_app_theme: "dark",
    kelma_language: "ar",
    ["kelma_smart_memory:" + "223e4567-e89b-42d3-a456-426614174000"]: "another account"
  });
  const session = memoryStorage({
    kelma_composer_draft_v1: "unfinished private draft",
    kelma_chat_scroll_positions_v2: "{}",
    unrelated_tab_preference: "keep"
  });

  const result = clearAccountLocalData({ userId, localStorage: local, sessionStorage: session });
  assert.equal(result.cleared, true);
  assert.equal(local.has("kelma_smart_memory:" + userId), false);
  assert.equal(local.has("kelma_smart_memory_consent:" + userId), false);
  assert.equal(local.has("kelma_guest_pending_conversation"), false);
  assert.equal(local.has("kelma_app_theme"), true);
  assert.equal(local.has("kelma_language"), true);
  assert.equal(local.has("kelma_smart_memory:223e4567-e89b-42d3-a456-426614174000"), true);
  assert.equal(session.has("kelma_composer_draft_v1"), false);
  assert.equal(session.has("kelma_chat_scroll_positions_v2"), false);
  assert.equal(session.has("unrelated_tab_preference"), true);
});

test("preserves unassociated guest imports and malformed import data", () => {
  const local = memoryStorage({
    kelma_guest_pending_conversation: JSON.stringify({ ownerUserId: null, messages: [{ role: "user", content: "guest" }] })
  });
  clearAccountLocalData({ userId, localStorage: local });
  assert.equal(local.has("kelma_guest_pending_conversation"), true);
  local.setItem("kelma_guest_pending_conversation", "{broken");
  clearAccountLocalData({ userId, localStorage: local });
  assert.equal(local.getItem("kelma_guest_pending_conversation"), "{broken");
});

test("rejects invalid IDs without touching storage", () => {
  const local = memoryStorage({ "kelma_smart_memory:not-an-id": "keep" });
  const result = clearAccountLocalData({ userId: "not-an-id", localStorage: local });
  assert.equal(result.cleared, false);
  assert.equal(local.has("kelma_smart_memory:not-an-id"), true);
});

test("reports failure when either browser storage is unavailable", () => {
  const local = memoryStorage({ ["kelma_smart_memory:" + userId]: "private note" });
  const result = clearAccountLocalData({ userId, localStorage: local });
  assert.equal(result.cleared, false);
  assert.equal(result.reason, "storage-unavailable");
  assert.equal(local.has("kelma_smart_memory:" + userId), true);
});

test("does not claim success when a sensitive key cannot be removed", () => {
  const local = {
    getItem: key => key === "kelma_smart_memory:" + userId ? "private note" : null,
    removeItem: () => { throw new Error("blocked"); }
  };
  const session = memoryStorage();
  const result = clearAccountLocalData({ userId, localStorage: local, sessionStorage: session });
  assert.equal(result.cleared, false);
  assert.ok(result.failedKeys.includes("kelma_smart_memory:" + userId));
});

test("does not clear active tab state when deleting a previous account after an identity switch", () => {
  const local = memoryStorage({
    ["kelma_smart_memory:" + userId]: "old account note",
    kelma_last_conversation: "new-account-conversation"
  });
  const session = memoryStorage({
    kelma_composer_draft_v1: "new account draft",
    kelma_chat_scroll_positions_v2: "{}"
  });
  const result = clearAccountLocalData({
    userId,
    localStorage: local,
    sessionStorage: session,
    clearCurrentTabState: false
  });
  assert.equal(result.cleared, true);
  assert.equal(local.has("kelma_smart_memory:" + userId), false);
  assert.equal(local.has("kelma_last_conversation"), true);
  assert.equal(session.has("kelma_composer_draft_v1"), true);
  assert.equal(session.has("kelma_chat_scroll_positions_v2"), true);
});
