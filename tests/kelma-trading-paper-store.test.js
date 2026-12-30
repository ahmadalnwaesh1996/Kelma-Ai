"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const store = require("../trading/paper-store");

test.beforeEach(() => store.clearAllForTests());

test("market catalogue is server-generated and explicitly labeled synthetic demo data by default", async () => {
  const market = await store.getMarketQuotes();
  assert.equal(market.provider, "simulated_demo");
  assert.equal(market.isLive, false);
  assert.equal(market.quotes.length, 12);
  const apple = market.quotes.find(item => item.symbol === "AAPL");
  assert.equal(apple.price, 189.4);
  assert.equal(apple.source, "simulated_demo");
  assert.equal(apple.isDemo, true);
});

test("paper accounts are isolated by authenticated user id", async () => {
  const a = store.readPaperAccount("user-a");
  const b = store.readPaperAccount("user-b");
  assert.equal(a.summary.cash, 10000);
  assert.equal(b.summary.cash, 10000);
  assert.equal(a.marketDataMode, "simulated_demo");
  await store.setPaperMode("user-a", "auto_paper");
  assert.equal(store.readPaperAccount("user-b").account.mode, "manual");
});

test("paper order requires an idempotency key and duplicate key cannot fill twice", async () => {
  const input = { symbol: "AAPL", side: "buy", quantity: 1, approved: true };
  await assert.rejects(store.executePaperOrder("user-a", input), error => error.code === "IDEMPOTENCY_KEY_REQUIRED");
  const first = await store.executePaperOrder("user-a", input, "order-key-0001");
  const second = await store.executePaperOrder("user-a", input, "order-key-0001");
  assert.equal(first.order.id, second.order.id);
  assert.equal(first.order.quoteSource, "simulated_demo");
  assert.equal(second.duplicate, true);
  assert.equal(store.readPaperAccount("user-a").summary.positions[0].quantity, 1);
});

test("concurrent duplicate requests are serialized and cannot double-fill", async () => {
  const input = { symbol: "AAPL", side: "buy", quantity: 1, approved: true };
  const results = await Promise.all([
    store.executePaperOrder("user-a", input, "concurrent-order-001"),
    store.executePaperOrder("user-a", input, "concurrent-order-001")
  ]);
  assert.equal(results.filter(item => item.duplicate).length, 1);
  assert.equal(store.readPaperAccount("user-a").account.orders.length, 1);
  assert.equal(store.readPaperAccount("user-a").summary.positions[0].quantity, 1);
});

test("manual approval, risk checks and emergency stop remain enforced by paper engine", async () => {
  await assert.rejects(
    store.executePaperOrder("user-a", { symbol: "AAPL", side: "buy", quantity: 1 }, "manual-no-approval"),
    error => error.code === "APPROVAL_REQUIRED"
  );
  await store.setEmergencyStop("user-a", true);
  await assert.rejects(
    store.executePaperOrder("user-a", { symbol: "AAPL", side: "buy", quantity: 1, approved: true }, "stopped-key-001"),
    error => error.code === "EMERGENCY_STOP"
  );
});

test("paper engine enforces order size, position concentration, and no short selling", async () => {
  await assert.rejects(
    store.executePaperOrder("user-a", { symbol: "AAPL", side: "buy", quantity: 10, approved: true }, "large-order-001"),
    error => error.code === "ORDER_LIMIT_EXCEEDED"
  );
  await assert.rejects(
    store.executePaperOrder("user-a", { symbol: "AAPL", side: "sell", quantity: 1, approved: true }, "short-order-001"),
    error => error.code === "SHORT_SELL_DISABLED"
  );
});

test("auto-paper mode can execute without manual approval but still uses the risk engine", async () => {
  await store.setPaperMode("user-a", "auto_paper");
  const result = await store.executePaperOrder("user-a", { symbol: "AAPL", side: "buy", quantity: 1 }, "auto-paper-key-01");
  assert.equal(result.account.orders.length, 1);
  assert.equal(result.order.mode, "auto_paper");
});

test("reset clears one user's paper account and leaves other accounts untouched", async () => {
  await store.setPaperMode("user-a", "auto_paper");
  await store.setPaperMode("user-b", "auto_paper");
  await store.resetPaperAccount("user-a");
  assert.equal(store.readPaperAccount("user-a").account.mode, "manual");
  assert.equal(store.readPaperAccount("user-b").account.mode, "auto_paper");
});
