"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const store = require("../trading/paper-store");

test.beforeEach(() => store.clearAllForTests());

test("paper accounts are isolated by authenticated user id", () => {
  const a = store.readPaperAccount("user-a");
  const b = store.readPaperAccount("user-b");
  assert.equal(a.summary.cash, 10000);
  assert.equal(b.summary.cash, 10000);
  store.setPaperMode("user-a", "auto_paper");
  assert.equal(store.readPaperAccount("user-b").account.mode, "manual");
});

test("paper order requires an idempotency key and duplicate key cannot fill twice", () => {
  const input = { symbol: "AAPL", side: "buy", quantity: 1, approved: true };
  assert.throws(() => store.executePaperOrder("user-a", input), /مفتاح فريد/);
  const first = store.executePaperOrder("user-a", input, "order-key-1");
  const second = store.executePaperOrder("user-a", input, "order-key-1");
  assert.equal(first.order.id, second.order.id);
  assert.equal(second.duplicate, true);
  assert.equal(store.readPaperAccount("user-a").summary.positions[0].quantity, 1);
});

test("manual approval, risk checks and emergency stop remain enforced server-side", () => {
  assert.throws(() => store.executePaperOrder("user-a", { symbol: "AAPL", side: "buy", quantity: 1 }, "manual-no-approval"), /اعتماد/);
  store.setEmergencyStop("user-a", true);
  assert.throws(() => store.executePaperOrder("user-a", { symbol: "AAPL", side: "buy", quantity: 1, approved: true }, "stopped"), /الطوارئ/);
});

test("reset clears one user's paper account and leaves other accounts untouched", () => {
  store.setPaperMode("user-a", "auto_paper");
  store.setPaperMode("user-b", "auto_paper");
  store.resetPaperAccount("user-a");
  assert.equal(store.readPaperAccount("user-a").account.mode, "manual");
  assert.equal(store.readPaperAccount("user-b").account.mode, "auto_paper");
});
