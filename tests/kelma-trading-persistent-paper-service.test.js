"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createAccount } = require("../trading/paper-portfolio");
const { createPersistentPaperService } = require("../trading/persistent-paper-service");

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

test("persistent service loads the server account without creating a local fallback", async () => {
  const store = fakeStore();
  const service = createPersistentPaperService({ store });
  const result = await service.readPaperAccount("user-1");
  assert.equal(result.account.cash, 10000);
  assert.equal(result.persistence, "supabase");
  assert.equal(result.execution, "paper");
  assert.equal(result.stateVersion, 0);
});

test("paper orders persist an idempotency key and balanced trade/fee ledger entries", async () => {
  const store = fakeStore();
  const service = createPersistentPaperService({ store });
  const input = { symbol: "AAPL", side: "buy", quantity: 1, approved: true };
  const first = await service.executePaperOrder("user-1", input, "order-key-0001");
  const duplicate = await service.executePaperOrder("user-1", input, "order-key-0001");

  assert.equal(first.account.orders.length, 1);
  assert.equal(first.account.orders[0].idempotencyKey, "order-key-0001");
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.account.orders.length, 1);
  assert.equal(store.commits.length, 1);
  assert.deepEqual(store.commits[0].ledgerEntries.map(item => item.entryType), ["trade_debit", "fee"]);
  const ledgerDelta = Number(store.commits[0].ledgerEntries[0].amount) + Number(store.commits[0].ledgerEntries[1].amount);
  assert.ok(Math.abs(ledgerDelta - Number((first.account.cash - 10000).toFixed(8))) < 1e-8);
});

test("manual approval and emergency stop remain enforced by the paper portfolio engine", async () => {
  const service = createPersistentPaperService({ store: fakeStore() });
  await assert.rejects(
    service.executePaperOrder("user-1", { symbol: "AAPL", side: "buy", quantity: 1 }, "manual-key-0001"),
    /اعتماد/
  );
  await service.setEmergencyStop("user-1", true);
  await assert.rejects(
    service.executePaperOrder("user-1", { symbol: "AAPL", side: "buy", quantity: 1, approved: true }, "stopped-key-001"),
    /الطوارئ/
  );
});

test("mode changes and emergency stop use versioned persistent commits", async () => {
  const store = fakeStore();
  const service = createPersistentPaperService({ store });
  const changed = await service.setPaperMode("user-1", "auto_paper");
  const stopped = await service.setEmergencyStop("user-1", true);
  assert.equal(changed.account.mode, "auto_paper");
  assert.equal(stopped.account.emergencyStop, true);
  assert.equal(stopped.stateVersion, 2);
});

test("optimistic conflicts reload state and retry instead of overwriting concurrent changes", async () => {
  const store = fakeStore();
  store.setForceConflict(true);
  const service = createPersistentPaperService({ store });
  const result = await service.setPaperMode("user-1", "auto_paper");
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
