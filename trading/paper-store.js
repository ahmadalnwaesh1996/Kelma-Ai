"use strict";

const { randomUUID } = require("crypto");
const { createAccount, snapshot } = require("./paper-portfolio");
const { evaluatePaperOrder } = require("./paper-engine");
const { createDemoQuoteProvider } = require("./demo-quote-provider");

const accounts = new Map();
const MAX_ACCOUNTS = 5000;
const MAX_IDEMPOTENCY_KEYS = 500;
const quoteProvider = createDemoQuoteProvider();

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
    marketDataMode: "simulated_demo"
  };
}

function getMarketQuotes() {
  const quotes = Object.keys(require("./demo-quote-provider").DEMO_INSTRUMENTS)
    .map(symbol => quoteProvider.getQuoteSync(symbol))
    .filter(Boolean)
    .map(quote => ({
      symbol: quote.symbol, name: quote.name, assetClass: quote.assetClass,
      bid: quote.bid, ask: quote.ask, price: (quote.bid + quote.ask) / 2,
      timestamp: quote.timestamp, source: quote.source, isDemo: quote.isDemo
    }));
  return {
    provider: "simulated_demo",
    label: "أسعار اصطناعية تجريبية",
    isLive: false,
    quotes
  };
}

function setPaperMode(userId, mode) {
  if (!["manual", "auto_paper"].includes(mode)) {
    const error = new Error("وضع التشغيل غير صالح.");
    error.code = "INVALID_MODE";
    throw error;
  }
  const entry = getAccount(userId);
  entry.account.mode = mode;
  return readPaperAccount(userId);
}

function executePaperOrder(userId, input, idempotencyKey) {
  const entry = getAccount(userId);
  const key = String(idempotencyKey || "").trim();
  if (!key || key.length < 8 || key.length > 128) {
    const error = new Error("يلزم مفتاح فريد للأمر لمنع التكرار.");
    error.code = "IDEMPOTENCY_KEY_REQUIRED";
    throw error;
  }
  if (entry.idempotency.has(key)) {
    return { ...entry.idempotency.get(key), duplicate: true };
  }
  if (!input || typeof input !== "object") {
    const error = new Error("بيانات الأمر غير صالحة.");
    error.code = "INVALID_ORDER";
    throw error;
  }

  const quote = quoteProvider.getQuoteSync(input.symbol);
  if (!quote) {
    const error = new Error("الأصل غير موجود في قائمة الأسعار التجريبية.");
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
    idempotencyKey: key,
    mode: account.mode
  };
  account.orders = [order, ...(account.orders || [])].slice(0, 100);

  const response = {
    account,
    order,
    summary: snapshot(account),
    execution: "paper",
    persistence: "memory_only",
    marketDataMode: "simulated_demo",
    duplicate: false
  };
  entry.idempotency.set(key, response);
  while (entry.idempotency.size > MAX_IDEMPOTENCY_KEYS) {
    entry.idempotency.delete(entry.idempotency.keys().next().value);
  }
  return response;
}

function setEmergencyStop(userId, enabled) {
  if (typeof enabled !== "boolean") {
    const error = new Error("قيمة إيقاف الطوارئ غير صالحة.");
    error.code = "INVALID_EMERGENCY_STOP";
    throw error;
  }
  const entry = getAccount(userId);
  entry.account.emergencyStop = enabled;
  return readPaperAccount(userId);
}

function resetPaperAccount(userId) {
  const key = String(userId || "").trim();
  if (!key) throw new Error("تعذر تحديد حساب المستخدم.");
  accounts.set(key, { account: createAccount(), idempotency: new Map() });
  return readPaperAccount(key);
}

function clearAllForTests() {
  accounts.clear();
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
