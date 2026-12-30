"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { INITIAL_CASH, createAccount, snapshot, placeOrder } = require("../trading/paper-portfolio");

test("new paper account starts with exactly $10,000 and no positions", () => {
  const account = createAccount();
  assert.equal(account.initialCash, 10000);
  assert.equal(account.cash, INITIAL_CASH);
  assert.deepEqual(account.positions, []);
  assert.equal(snapshot(account).equity, 10000);
});

test("buy order records a paper fill, fee and position without a broker", () => {
  const account = createAccount();
  const result = placeOrder(account, { symbol: "AAPL", side: "buy", quantity: 1, approved: true });
  assert.equal(result.order.execution, "paper");
  assert.equal(result.order.status, "filled");
  assert.equal(result.account.positions[0].quantity, 1);
  assert.ok(result.account.cash < 10000);
  assert.ok(result.order.fee > 0);
});

test("manual mode requires explicit approval", () => {
  const account = createAccount();
  assert.throws(() => placeOrder(account, { symbol: "AAPL", side: "buy", quantity: 1 }), /اعتماد/);
});

test("auto paper mode still executes only the local paper simulator", () => {
  const account = createAccount();
  account.mode = "auto_paper";
  const result = placeOrder(account, { symbol: "AAPL", side: "buy", quantity: 1 });
  assert.equal(result.order.execution, "paper");
});

test("orders above five percent of equity and concentrated positions are blocked", () => {
  const account = createAccount();
  assert.throws(() => placeOrder(account, { symbol: "AAPL", side: "buy", quantity: 3, approved: true }), /5%/);
  assert.throws(() => placeOrder(account, { symbol: "BTCUSD", side: "buy", quantity: 0.03, approved: true }), /5%|20%/);
});

test("selling is limited to held units and short selling is blocked", () => {
  const account = createAccount();
  assert.throws(() => placeOrder(account, { symbol: "AAPL", side: "sell", quantity: 1, approved: true }), /البيع يتجاوز/);
});

test("emergency stop blocks all orders", () => {
  const account = createAccount();
  account.emergencyStop = true;
  assert.throws(() => placeOrder(account, { symbol: "AAPL", side: "buy", quantity: 1, approved: true }), /الطوارئ/);
});

test("unsupported market symbols and invalid quantities are rejected", () => {
  const account = createAccount();
  assert.throws(() => placeOrder(account, { symbol: "FAKE", side: "buy", quantity: 1, approved: true }));
  assert.throws(() => placeOrder(account, { symbol: "AAPL", side: "buy", quantity: 0, approved: true }));
});
