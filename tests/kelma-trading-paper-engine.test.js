"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { evaluatePaperOrder, PaperTradeError } = require("../trading/paper-engine");

const now = 1800000000000;
const base = {
  symbol: "AAPL",
  assetClass: "equity",
  side: "buy",
  quantity: 1,
  orderType: "market",
  approved: true,
  quote: { bid: 99.9, ask: 100, timestamp: now }
};
const options = {
  nowMs: now,
  operatingMode: "manual",
  account: { cashBalance: 10000, positions: [] }
};

function codeFor(input, extra = {}) {
  assert.throws(
    () => evaluatePaperOrder(input, { ...options, ...extra }),
    error => error instanceof PaperTradeError
  );
}

test("market buy produces a deterministic paper fill with adverse slippage and fee", () => {
  const result = evaluatePaperOrder(base, options);
  assert.equal(result.status, "filled");
  assert.equal(result.execution, "paper");
  assert.equal(result.brokerConnected, false);
  assert.equal(result.fillPrice, 100.05);
  assert.equal(result.fee, 0.050025);
  assert.equal(result.cashDelta, -100.100025);
});

test("manual mode requires explicit approval and emergency stop blocks execution", () => {
  codeFor({ ...base, approved: false });
  codeFor(base, { emergencyStop: true });
});

test("automatic mode can evaluate without manual approval but remains paper-only", () => {
  const result = evaluatePaperOrder({ ...base, approved: false }, { ...options, operatingMode: "auto_paper" });
  assert.equal(result.execution, "paper");
  assert.equal(result.status, "filled");
});

test("quote currency must match the USD paper account currency", () => {
  codeFor({ ...base, quote: { ...base.quote, quoteCurrency: "USDT" } });
  const result = evaluatePaperOrder(
    { ...base, quote: { ...base.quote, quoteCurrency: "USD" } },
    options
  );
  assert.equal(result.quoteCurrency, "USD");
});

test("stale and crossed quotes are rejected", () => {
  codeFor({ ...base, quote: { bid: 101, ask: 100, timestamp: now } });
  codeFor({ ...base, quote: { bid: 99, ask: 100, timestamp: now - 31000 } });
});

test("limit orders remain pending until the market reaches the limit", () => {
  const result = evaluatePaperOrder(
    { ...base, orderType: "limit", limitPrice: 99 },
    options
  );
  assert.equal(result.status, "pending");
  assert.equal(result.reason, "LIMIT_NOT_REACHED");
});

test("buy orders cannot exceed available cash or configured order risk", () => {
  codeFor(base, { account: { cashBalance: 10, positions: [] } });
  codeFor(base, { riskLimits: { maxOrderNotional: 50 } });
});

test("daily loss and position concentration limits stop new exposure", () => {
  codeFor(base, { account: { cashBalance: 10000, positions: [], dailyPnlPct: -0.02 } });
  codeFor({ ...base, quantity: 30 }, { riskLimits: { maxOrderNotional: 10000, maxPositionPct: 0.20 } });
});

test("selling more than held quantity is rejected and short selling is disabled", () => {
  codeFor({ ...base, side: "sell" }, {
    account: { cashBalance: 10000, positions: [] },
    riskLimits: { maxOrderNotional: 10000 }
  });
});

test("order validation rejects unsupported assets and malformed symbols", () => {
  codeFor({ ...base, assetClass: "unknown" });
  codeFor({ ...base, symbol: "AAPL;DROP" });
});
