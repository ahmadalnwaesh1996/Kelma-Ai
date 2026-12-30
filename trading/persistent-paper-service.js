"use strict";

const { createAccount, snapshot } = require("./paper-portfolio");
const { evaluatePaperOrder } = require("./paper-engine");
const { createMarketDataProvider } = require("./market-data-provider");

class PaperStateConflictError extends Error {
  constructor() {
    super("تغيّرت المحفظة بالتزامن مع الطلب. أعد المحاولة.");
    this.name = "PaperStateConflictError";
    this.code = "PAPER_STATE_CONFLICT";
    this.status = 409;
  }
}

function money(value) {
  return Math.round((Number(value) + Number.EPSILON) * 1e8) / 1e8;
}

function createPersistentPaperService(options = {}) {
  const store = options.store;
  const makeId = options.makeId || (() => require("crypto").randomUUID());
  const quoteProvider = options.quoteProvider || createMarketDataProvider();
  const engineOptions = options.engineOptions || {};
  if (!store || typeof store.readPaperAccount !== "function" ||
      typeof store.commitPaperState !== "function") {
    throw new TypeError("A persistent paper store is required.");
  }
  if (!quoteProvider || typeof quoteProvider.getQuote !== "function") {
    throw new TypeError("A server-side quote provider is required.");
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
      marketDataMode: quoteProvider.mode || "simulated_demo",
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

  function applyFill(account, input, quote, fill) {
    const position = (account.positions || []).find(item =>
      item.symbol === fill.symbol && item.assetClass === fill.assetClass
    );
    const held = position ? Number(position.quantity) : 0;
    let realizedPnl = 0;

    if (fill.side === "buy") {
      const nextQuantity = money(held + fill.quantity);
      const averagePrice = held > 0
        ? money(((Number(position.averagePrice) * held) + fill.fillPrice * fill.quantity) / nextQuantity)
        : fill.fillPrice;
      if (position) {
        position.quantity = nextQuantity;
        position.averagePrice = averagePrice;
      } else {
        account.positions.push({
          symbol: fill.symbol,
          name: quote.name,
          assetClass: fill.assetClass,
          quantity: nextQuantity,
          averagePrice
        });
      }
    } else {
      realizedPnl = money((fill.fillPrice - Number(position.averagePrice)) * fill.quantity - fill.fee);
      position.quantity = money(held - fill.quantity);
      if (position.quantity <= 0.00000001) {
        account.positions = account.positions.filter(item => item !== position);
      }
    }

    account.cash = money(Number(account.cash) + fill.cashDelta);
    const order = {
      id: "P-" + makeId(),
      symbol: fill.symbol,
      name: quote.name,
      assetClass: fill.assetClass,
      side: fill.side,
      quantity: fill.quantity,
      price: fill.fillPrice,
      notional: fill.notional,
      fee: fill.fee,
      status: "filled",
      execution: "paper",
      orderType: "market",
      createdAt: new Date().toISOString(),
      realizedPnl,
      quoteTimestamp: fill.quoteTimestamp,
      quoteSource: quote.source,
      quoteVenue: quote.venue || null,
      quoteCurrency: quote.quoteCurrency || null,
      quoteTimestampKind: quote.timestampKind || "provider_timestamp",
      mode: account.mode
    };
    account.orders = [order, ...(account.orders || [])].slice(0, 100);
    return order;
  }

  return Object.freeze({
    async readPaperAccount(userId) {
      return response(await load(userId));
    },

    async getMarketQuotes() {
      if (typeof quoteProvider.listQuotes !== "function") {
        const error = new Error("مزود الأسعار لا يدعم عرض قائمة السوق.");
        error.code = "MARKET_DATA_UNAVAILABLE";
        error.status = 503;
        throw error;
      }
      const market = await quoteProvider.listQuotes();
      if (!Array.isArray(market)) return market;
      return {
        provider: "simulated_demo",
        label: "أسعار اصطناعية تجريبية",
        isLive: false,
        providers: [{ id: "simulated_demo", status: "active", isLive: false }],
        quotes: market.filter(Boolean).map(quote => ({
          symbol: quote.symbol, name: quote.name, assetClass: quote.assetClass,
          bid: quote.bid, ask: quote.ask, price: (quote.bid + quote.ask) / 2,
          timestamp: quote.timestamp, source: quote.source, isDemo: quote.isDemo === true
        }))
      };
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
        (before) => [{
          entryType: "reset",
          amount: money(10000 - Number(before.cash)),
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
      if (!input || typeof input !== "object") {
        const error = new Error("بيانات الأمر غير صالحة.");
        error.code = "INVALID_ORDER";
        error.status = 400;
        throw error;
      }

      for (let attempt = 0; attempt < 3; attempt++) {
        const current = await load(userId);
        const alreadySaved = (current.account.orders || []).find(order => order.idempotencyKey === key);
        if (alreadySaved) return response(current, true);

        const quote = await quoteProvider.getQuote(input.symbol);
        if (!quote || typeof quote.isDemo !== "boolean" || !quote.source ||
            (quote.isDemo && quote.source !== "simulated_demo") ||
            (!quote.isDemo && quote.source === "simulated_demo")) {
          const error = new Error("مصدر السعر التجريبي غير متاح أو غير معرّف بوضوح.");
          error.code = "QUOTE_UNAVAILABLE";
          error.status = 503;
          throw error;
        }

        const next = structuredClone(current.account);
        const fill = evaluatePaperOrder({
          symbol: input.symbol,
          assetClass: quote.assetClass,
          side: input.side,
          quantity: input.quantity,
          orderType: "market",
          approved: input.approved === true,
          quote
        }, {
          ...engineOptions,
          operatingMode: next.mode || "manual",
          emergencyStop: next.emergencyStop === true,
          account: {
            cashBalance: Number(next.cash),
            positions: (next.positions || []).map(position => ({
              symbol: position.symbol,
              assetClass: position.assetClass,
              quantity: Number(position.quantity),
              averageEntryPrice: Number(position.averagePrice),
              markPrice: Number(position.averagePrice)
            })),
            dailyPnlPct: Number.isFinite(next.dailyPnlPct) ? next.dailyPnlPct : 0
          }
        });

        if (fill.status !== "filled") {
          const error = new Error("هذا النوع من الأوامر غير مدعوم في مسار الحفظ الدائم حالياً.");
          error.code = "ORDER_NOT_EXECUTABLE";
          error.status = 422;
          throw error;
        }

        const order = applyFill(next, input, quote, fill);
        order.idempotencyKey = key;
        const tradeAmount = input.side === "buy" ? -Number(fill.notional) : Number(fill.notional);
        const tradeBalance = money(Number(current.account.cash) + tradeAmount);
        const ledgerEntries = [
          {
            entryType: input.side === "buy" ? "trade_debit" : "trade_credit",
            amount: tradeAmount,
            balanceAfter: tradeBalance,
            idempotencyKey: key + ":trade"
          },
          {
            entryType: "fee",
            amount: -Number(fill.fee),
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
