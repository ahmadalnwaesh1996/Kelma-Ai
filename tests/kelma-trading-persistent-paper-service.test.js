"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createAccount } = require("../trading/paper-portfolio");
const { createPersistentPaperService } = require("../trading/persistent-paper-service");
const { createDemoQuoteProvider } = require("../trading/demo-quote-provider");

function fakeStore() {
  let account = createAccount();
  let version = 0;
  const orders = new Map();
  const commits = [];
  let forceConflict = false;

  return {
    commits,
    orders,
    setForceConflict(value) { forceConflict = value; },
    async readPaperAccount() {
      return { account: structuredClone(account), stateVersion: version };
    },
    async commitPaperState(_userId, expectedVersion, next, order, ledgerEntries) {
      if (order && orders.has(order.idempotencyKey)) {
        return { ok: true, duplicate: true, account: structuredClone(account), stateVersion: version };
      }
      if (forceConflict) {
        forceConflict = false;
        version++;
        return { ok: false, conflict: true, account: structuredClone(account), stateVersion: version };
      }
      if (expectedVersion !== version) {
        return { ok: false, conflict: true, account: structuredClone(account), stateVersion: version };
      }
      account = structuredClone(next);
      version++;
      if (order) orders.set(order.idempotencyKey, structuredClone(order));
      commits.push({ order: structuredClone(order), ledgerEntries: structuredClone(ledgerEntries) });
      return { ok: true, duplicate: false, account: structuredClone(account), stateVersion: version };
    }
  };
}

function serviceFor(store, options = {}) {
  return createPersistentPaperService({
    store,
    quoteProvider: options.quoteProvider || createDemoQuoteProvider({ now: () => 1760000000000 }),
    engineOptions: { nowMs: 1760000000000, slippageBps: 5, feeBps: 5 }
  });
}

test("persistent service loads the server account without creating a local fallback", async () => {
  const store = fakeStore();
  const result = await serviceFor(store).readPaperAccount("user-1");
  assert.equal(result.account.cash, 10000);
  assert.equal(result.persistence, "supabase");
  assert.equal(result.execution, "paper");
  assert.equal(result.marketDataMode, "simulated_demo");
  assert.equal(result.stateVersion, 0);
});

test("persistent service returns the same clearly labeled server-side demo quote catalogue", async () => {
  const market = await serviceFor(fakeStore()).getMarketQuotes();
  assert.equal(market.provider, "simulated_demo");
  assert.equal(market.isLive, false);
  assert.equal(market.label, "أسعار اصطناعية تجريبية");
  assert.equal(market.quotes.length, 12);
  assert.equal(market.quotes.find(item => item.symbol === "AAPL").price, 189.4);
  assert.equal(market.quotes.find(item => item.symbol === "BTCUSDT").isDemo, true);
});

test("persistent paper execution accepts only a valid server-side live quote and records its provenance", async () => {
  const store = fakeStore();
  const quoteProvider = {
    mode: "mixed",
    async getQuote(symbol) {
      return {
        symbol, name: "Bitcoin / Tether", assetClass: "crypto",
        bid: 64999, ask: 65001, timestamp: 1760000000000,
        timestampKind: "received_at", source: "binance_spot_rest",
        venue: "Binance Spot", quoteCurrency: "USD", isDemo: false
      };
    },
    async listQuotes() { return { provider: "mixed", isLive: true, quotes: [] }; }
  };
  const service = createPersistentPaperService({
    store, quoteProvider,
    engineOptions: { nowMs: 1760000000000, slippageBps: 5, feeBps: 5 }
  });
  const result = await service.executePaperOrder(
    "user-1", { symbol: "BTCUSDT", side: "buy", quantity: 0.001, approved: true }, "live-crypto-key-01"
  );
  const order = result.account.orders[0];
  assert.equal(order.quoteSource, "binance_spot_rest");
  assert.equal(order.quoteVenue, "Binance Spot");
  assert.equal(order.quoteCurrency, "USDT");
  assert.equal(order.quoteTimestampKind, "received_at");
  assert.equal(result.marketDataMode, "mixed");
});

test("persistent paper execution rejects a live quote whose currency differs from the USD account", async () => {
  const quoteProvider = {
    mode: "mixed",
    async getQuote(symbol) {
      return {
        symbol, name: "Bitcoin / Tether", assetClass: "crypto",
        bid: 64999, ask: 65001, timestamp: 1760000000000,
        timestampKind: "received_at", source: "binance_spot_rest",
        venue: "Binance Spot", quoteCurrency: "USDT", isDemo: false
      };
    },
    async listQuotes() { return { provider: "mixed", isLive: true, quotes: [] }; }
  };
  const service = createPersistentPaperService({
    store: fakeStore(), quoteProvider,
    engineOptions: { nowMs: 1760000000000 }
  });
  await assert.rejects(
    service.executePaperOrder(
      "user-1", { symbol: "BTCUSDT", side: "buy", quantity: 0.001, approved: true }, "usdt-currency-key-01"
    ),
    error => error.code === "QUOTE_CURRENCY_MISMATCH"
  );
});

test("persistent paper orders pass through the risk engine and persist balanced ledger entries", async () => {
  const store = fakeStore();
  const service = serviceFor(store);
  const input = { symbol: "AAPL", side: "buy", quantity: 1, approved: true };
  const first = await service.executePaperOrder("user-1", input, "order-key-0001");
  const duplicate = await service.executePaperOrder("user-1", input, "order-key-0001");

  assert.equal(first.account.orders.length, 1);
  assert.equal(first.account.orders[0].idempotencyKey, "order-key-0001");
  assert.equal(first.account.orders[0].quoteSource, "simulated_demo");
  assert.equal(first.account.positions[0].quantity, 1);
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.account.orders.length, 1);
  assert.equal(store.commits.length, 1);
  assert.deepEqual(store.commits[0].ledgerEntries.map(item => item.entryType), ["trade_debit", "fee"]);
  const ledgerDelta = Number(store.commits[0].ledgerEntries[0].amount) + Number(store.commits[0].ledgerEntries[1].amount);
  assert.ok(Math.abs(ledgerDelta - Number((first.account.cash - 10000).toFixed(8))) < 1e-8);
});

test("manual approval, auto-paper mode and emergency stop are enforced by the risk engine", async () => {
  const store = fakeStore();
  const service = serviceFor(store);
  await assert.rejects(
    service.executePaperOrder("user-1", { symbol: "AAPL", side: "buy", quantity: 1 }, "manual-key-0001"),
    error => error.code === "APPROVAL_REQUIRED"
  );
  await service.setPaperMode("user-1", "auto_paper");
  const automatic = await service.executePaperOrder(
    "user-1", { symbol: "AAPL", side: "buy", quantity: 1 }, "auto-paper-key-01"
  );
  assert.equal(automatic.account.orders.length, 1);
  await service.setEmergencyStop("user-1", true);
  await assert.rejects(
    service.executePaperOrder("user-1", { symbol: "AAPL", side: "buy", quantity: 1 }, "stopped-key-001"),
    error => error.code === "EMERGENCY_STOP"
  );
});

test("risk engine rejects oversized orders, short selling and unsupported symbols", async () => {
  const service = serviceFor(fakeStore());
  await assert.rejects(
    service.executePaperOrder("user-1", { symbol: "AAPL", side: "buy", quantity: 10, approved: true }, "large-order-001"),
    error => error.code === "ORDER_LIMIT_EXCEEDED"
  );
  await assert.rejects(
    service.executePaperOrder("user-1", { symbol: "AAPL", side: "sell", quantity: 1, approved: true }, "short-order-001"),
    error => error.code === "SHORT_SELL_DISABLED"
  );
  await assert.rejects(
    service.executePaperOrder("user-1", { symbol: "UNKNOWN", side: "buy", quantity: 1, approved: true }, "unknown-symbol-01"),
    error => error.code === "QUOTE_UNAVAILABLE"
  );
});

test("stale and non-demo quote sources fail closed", async () => {
  const staleProvider = createDemoQuoteProvider({ now: () => 1000 });
  const staleService = createPersistentPaperService({
    store: fakeStore(), quoteProvider: staleProvider,
    engineOptions: { nowMs: 100000, maxQuoteAgeMs: 1000 }
  });
  await assert.rejects(
    staleService.executePaperOrder("user-1", { symbol: "AAPL", side: "buy", quantity: 1, approved: true }, "stale-quote-001"),
    error => error.code === "STALE_QUOTE"
  );

  const untrustedService = createPersistentPaperService({
    store: fakeStore(),
    quoteProvider: { getQuote: async () => ({ bid: 10, ask: 10, timestamp: 1760000000000, assetClass: "equity" }) },
    engineOptions: { nowMs: 1760000000000 }
  });
  await assert.rejects(
    untrustedService.executePaperOrder("user-1", { symbol: "AAPL", side: "buy", quantity: 1, approved: true }, "untrusted-quote-01"),
    error => error.code === "QUOTE_UNAVAILABLE"
  );
});

test("mode changes and emergency stop use versioned persistent commits", async () => {
  const store = fakeStore();
  const service = serviceFor(store);
  const changed = await service.setPaperMode("user-1", "auto_paper");
  const stopped = await service.setEmergencyStop("user-1", true);
  assert.equal(changed.account.mode, "auto_paper");
  assert.equal(stopped.account.emergencyStop, true);
  assert.equal(stopped.stateVersion, 2);
});

test("optimistic conflicts reload state and retry instead of overwriting concurrent changes", async () => {
  const store = fakeStore();
  store.setForceConflict(true);
  const result = await serviceFor(store).setPaperMode("user-1", "auto_paper");
  assert.equal(result.account.mode, "auto_paper");
  assert.equal(result.stateVersion, 2);
});

test("reset is recorded in the append-only ledger and restores the virtual starting cash", async () => {
  const store = fakeStore();
  const service = createPersistentPaperService({ store, makeId: () => "fixed-id" });
  await service.setPaperMode("user-1", "auto_paper");
  const reset = await service.resetPaperAccount("user-1");
  assert.equal(reset.account.cash, 10000);
  assert.equal(reset.account.mode, "manual");
  assert.equal(store.commits.at(-1).ledgerEntries[0].entryType, "reset");
  assert.equal(store.commits.at(-1).ledgerEntries[0].balanceAfter, 10000);
});
