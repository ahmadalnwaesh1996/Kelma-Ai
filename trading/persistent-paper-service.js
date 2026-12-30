"use strict";

const { createAccount, snapshot, placeOrder } = require("./paper-portfolio");

class PaperStateConflictError extends Error {
  constructor() {
    super("تغيّرت المحفظة بالتزامن مع الطلب. أعد المحاولة.");
    this.name = "PaperStateConflictError";
    this.code = "PAPER_STATE_CONFLICT";
    this.status = 409;
  }
}

function createPersistentPaperService(options = {}) {
  const store = options.store;
  const makeId = options.makeId || (() => require("crypto").randomUUID());
  if (!store || typeof store.readPaperAccount !== "function" ||
      typeof store.commitPaperState !== "function") {
    throw new TypeError("A persistent paper store is required.");
  }

  function response(payload, duplicate = false) {
    const account = payload && payload.account;
    if (!account || typeof account !== "object") {
      throw new Error("تعذر استعادة بيانات محفظة التداول.");
    }
    return {
      account,
      summary: snapshot(account),
      execution: "paper",
      persistence: "supabase",
      stateVersion: payload.stateVersion,
      duplicate
    };
  }

  async function load(userId) {
    const payload = await store.readPaperAccount(userId);
    if (!payload || !payload.account || !Number.isSafeInteger(payload.stateVersion)) {
      throw new Error("استجابة التخزين الدائم لمحفظة التداول غير مكتملة.");
    }
    return payload;
  }

  async function commit(userId, payload, account, order = null, ledgerEntries = []) {
    return store.commitPaperState(
      userId,
      payload.stateVersion,
      account,
      order,
      ledgerEntries
    );
  }

  async function updateAccount(userId, mutate, ledgerFactory = () => []) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const current = await load(userId);
      const next = structuredClone(current.account);
      const mutationResult = mutate(next, current);
      const updated = mutationResult && typeof mutationResult === "object" ? mutationResult : next;
      const ledger = ledgerFactory(current.account, updated, mutationResult);
      const saved = await commit(userId, current, updated, null, ledger);
      if (saved?.conflict) continue;
      if (!saved?.ok) throw new Error("تعذر حفظ تغييرات محفظة التداول.");
      return response({ account: saved.account || updated, stateVersion: saved.stateVersion });
    }
    throw new PaperStateConflictError();
  }

  return Object.freeze({
    async readPaperAccount(userId) {
      return response(await load(userId));
    },

    async setPaperMode(userId, mode) {
      if (!["manual", "auto_paper"].includes(mode)) {
        const error = new Error("وضع التشغيل غير صالح.");
        error.code = "INVALID_MODE";
        error.status = 400;
        throw error;
      }
      return updateAccount(userId, account => { account.mode = mode; });
    },

    async setEmergencyStop(userId, enabled) {
      if (typeof enabled !== "boolean") {
        const error = new Error("قيمة إيقاف الطوارئ غير صالحة.");
        error.code = "INVALID_EMERGENCY_STOP";
        error.status = 400;
        throw error;
      }
      return updateAccount(userId, account => { account.emergencyStop = enabled; });
    },

    async resetPaperAccount(userId) {
      return updateAccount(
        userId,
        () => createAccount(),
        (before, after) => [{
          entryType: "reset",
          amount: Number((10000 - Number(before.cash)).toFixed(8)),
          balanceAfter: 10000,
          idempotencyKey: "reset-" + makeId(),
          metadata: { positionsCleared: (before.positions || []).length, ordersRetainedInHistory: true }
        }]
      );
    },

    async executePaperOrder(userId, input, idempotencyKey) {
      const key = String(idempotencyKey || "").trim();
      if (!key || key.length < 8 || key.length > 128) {
        const error = new Error("يلزم مفتاح فريد للأمر لمنع التكرار.");
        error.code = "IDEMPOTENCY_KEY_REQUIRED";
        error.status = 400;
        throw error;
      }

      for (let attempt = 0; attempt < 3; attempt++) {
        const current = await load(userId);
        const alreadySaved = (current.account.orders || []).find(order => order.idempotencyKey === key);
        if (alreadySaved) return response(current, true);

        const next = structuredClone(current.account);
        const result = placeOrder(next, input);
        const order = {
          ...result.order,
          idempotencyKey: key,
          mode: next.mode
        };
        next.orders = next.orders.map(item => item.id === order.id ? order : item);

        const beforeCash = Number(current.account.cash);
        const tradeBalance = input.side === "buy"
          ? beforeCash - Number(order.notional)
          : beforeCash + Number(order.notional);
        const ledgerEntries = [
          {
            entryType: input.side === "buy" ? "trade_debit" : "trade_credit",
            amount: input.side === "buy" ? -Number(order.notional) : Number(order.notional),
            balanceAfter: Number(tradeBalance.toFixed(8)),
            idempotencyKey: key + ":trade"
          },
          {
            entryType: "fee",
            amount: -Number(order.fee),
            balanceAfter: Number(next.cash),
            idempotencyKey: key + ":fee"
          }
        ];

        const saved = await commit(userId, current, next, order, ledgerEntries);
        if (saved?.duplicate) return response({ account: saved.account, stateVersion: saved.stateVersion }, true);
        if (saved?.conflict) continue;
        if (!saved?.ok) throw new Error("تعذر حفظ أمر التداول التجريبي.");
        return response({ account: saved.account || next, stateVersion: saved.stateVersion }, false);
      }
      throw new PaperStateConflictError();
    }
  });
}

module.exports = { PaperStateConflictError, createPersistentPaperService };
