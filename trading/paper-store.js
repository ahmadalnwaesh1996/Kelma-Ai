"use strict";

const { randomUUID } = require("crypto");
const { createAccount, snapshot } = require("./paper-portfolio");
const { evaluatePaperOrder } = require("./paper-engine");
const { createMarketDataProvider } = require("./market-data-provider");

const accounts = new Map();
const accountMutationQueues = new Map();
const MAX_ACCOUNTS = 5000;
const MAX_IDEMPOTENCY_KEYS = 500;
const quoteProvider = createMarketDataProvider();

function money(value) {
  return Math.round((Number(value) + Number.EPSILON) * 1e8) / 1e8;
}

function getAccount(userId) {
  const key = String(userId || "").trim();
  if (!key) throw new Error("تعذر تحديد حساب المستخدم.");
  if (!accounts.has(key)) {
    if (accounts.size >= MAX_ACCOUNTS) {
      const oldest = accounts.keys().next().value;
      accounts.delete(oldest);
    }
    accounts.set(key, { account: createAccount(), idempotency: new Map() });
  }
  return accounts.get(key);
}

function readPaperAccount(userId) {
  const entry = getAccount(userId);
  return {
    account: entry.account,
    summary: snapshot(entry.account),
    execution: "paper",
    persistence: "memory_only",
    marketDataMode: quoteProvider.mode || "simulated_demo"
  };
}

async function getMarketQuotes() {
  return quoteProvider.listQuotes();
}

function serializeAccountMutation(userId, task) {
  const key = String(userId || "").trim();
  if (!key) throw new Error("تعذر تحديد حساب المستخدم.");
  const previous = accountMutationQueues.get(key) || Promise.resolve();
  const current = previous.catch(() => {}).then(() => task(key));
  let tracked;
  tracked = current.finally(() => {
    if (accountMutationQueues.get(key) === tracked) accountMutationQueues.delete(key);
  });
  accountMutationQueues.set(key, tracked);
  return tracked;
}

function setPaperMode(userId, mode) {
  if (!["manual", "auto_paper"].includes(mode)) {
    const error = new Error("وضع التشغيل غير صالح.");
    error.code = "INVALID_MODE";
    throw error;
  }
  return serializeAccountMutation(userId, key => {
    const entry = getAccount(key);
    entry.account.mode = mode;
    return readPaperAccount(key);
  });
}

async function executePaperOrder(userId, input, idempotencyKey) {
  const key = String(idempotencyKey || "").trim();
  if (!key || key.length < 8 || key.length > 128) {
    const error = new Error("يلزم مفتاح فريد للأمر لمنع التكرار.");
    error.code = "IDEMPOTENCY_KEY_REQUIRED";
    throw error;
  }
  if (!input || typeof input !== "object") {
    const error = new Error("بيانات الأمر غير صالحة.");
    error.code = "INVALID_ORDER";
    throw error;
  }

  return serializeAccountMutation(userId, async userKey => {
    const entry = getAccount(userKey);
    if (entry.idempotency.has(key)) {
      return { ...entry.idempotency.get(key), duplicate: true };
    }

    const quote = await quoteProvider.getQuote(input.symbol);
    if (!quote) {
      const error = new Error("الأصل غير موجود في قائمة الأسعار المتاحة.");
      error.code = "QUOTE_UNAVAILABLE";
      throw error;
    }
    if (typeof quote.isDemo !== "boolean" || !quote.source ||
        (quote.isDemo && quote.source !== "simulated_demo") ||
        (!quote.isDemo && quote.source === "simulated_demo")) {
      const error = new Error("مصدر السعر غير موثوق أو غير محدد.");
      error.code = "QUOTE_UNAVAILABLE";
      throw error;
    }

    const account = entry.account;
    const fill = evaluatePaperOrder({
      symbol: input.symbol,
      assetClass: quote.assetClass,
      side: input.side,
      quantity: input.quantity,
      orderType: "market",
      approved: input.approved === true,
      quote
    }, {
      operatingMode: account.mode || "manual",
      emergencyStop: account.emergencyStop === true,
      account: {
        cashBalance: Number(account.cash),
        positions: (account.positions || []).map(position => ({
          symbol: position.symbol,
          assetClass: position.assetClass,
          quantity: Number(position.quantity),
          averageEntryPrice: Number(position.averagePrice),
          markPrice: Number(position.averagePrice)
        })),
        dailyPnlPct: Number.isFinite(account.dailyPnlPct) ? account.dailyPnlPct : 0
      }
    });

    if (fill.status !== "filled") {
      const error = new Error("هذا النوع من الأوامر غير مدعوم في المحاكاة الحالية.");
      error.code = "ORDER_NOT_EXECUTABLE";
      throw error;
    }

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
      id: "P-" + randomUUID(),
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
      idempotencyKey: key,
      mode: account.mode
    };
    account.orders = [order, ...(account.orders || [])].slice(0, 100);

    const result = {
      account,
      order,
      summary: snapshot(account),
      execution: "paper",
      persistence: "memory_only",
      marketDataMode: quoteProvider.mode || "simulated_demo",
      duplicate: false
    };
    entry.idempotency.set(key, result);
    while (entry.idempotency.size > MAX_IDEMPOTENCY_KEYS) {
      entry.idempotency.delete(entry.idempotency.keys().next().value);
    }
    return result;
  });
}

function setEmergencyStop(userId, enabled) {
  if (typeof enabled !== "boolean") {
    const error = new Error("قيمة إيقاف الطوارئ غير صالحة.");
    error.code = "INVALID_EMERGENCY_STOP";
    throw error;
  }
  return serializeAccountMutation(userId, key => {
    const entry = getAccount(key);
    entry.account.emergencyStop = enabled;
    return readPaperAccount(key);
  });
}

function resetPaperAccount(userId) {
  return serializeAccountMutation(userId, key => {
    accounts.set(key, { account: createAccount(), idempotency: new Map() });
    return readPaperAccount(key);
  });
}

function clearAllForTests() {
  accounts.clear();
  accountMutationQueues.clear();
}

module.exports = {
  readPaperAccount,
  getMarketQuotes,
  setPaperMode,
  executePaperOrder,
  setEmergencyStop,
  resetPaperAccount,
  clearAllForTests
};
