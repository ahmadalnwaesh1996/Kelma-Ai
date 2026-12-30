"use strict";

const ASSET_CLASSES = new Set([
  "equity", "forex", "crypto", "commodity", "index", "future", "option"
]);

class PaperTradeError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "PaperTradeError";
    this.code = code;
  }
}

function finitePositive(value, field) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) {
    throw new PaperTradeError("INVALID_" + field.toUpperCase(), "قيمة " + field + " يجب أن تكون أكبر من صفر.");
  }
  return number;
}

function money(value) {
  return Math.round((value + Number.EPSILON) * 1e8) / 1e8;
}

function evaluatePaperOrder(input, options = {}) {
  if (!input || typeof input !== "object") {
    throw new PaperTradeError("INVALID_ORDER", "بيانات الأمر غير صالحة.");
  }

  const symbol = String(input.symbol || "").trim().toUpperCase();
  const assetClass = String(input.assetClass || "");
  const side = String(input.side || "");
  const orderType = String(input.orderType || "market");
  const quantity = finitePositive(input.quantity, "quantity");

  if (!/^[A-Z0-9._/-]{1,32}$/.test(symbol)) {
    throw new PaperTradeError("INVALID_SYMBOL", "رمز الأصل غير صالح.");
  }
  if (!ASSET_CLASSES.has(assetClass)) {
    throw new PaperTradeError("INVALID_ASSET_CLASS", "فئة الأصل غير مدعومة.");
  }
  if (!["buy", "sell"].includes(side)) {
    throw new PaperTradeError("INVALID_SIDE", "اتجاه الأمر غير صالح.");
  }
  if (!["market", "limit"].includes(orderType)) {
    throw new PaperTradeError("INVALID_ORDER_TYPE", "نوع الأمر غير مدعوم.");
  }

  if (options.emergencyStop === true) {
    throw new PaperTradeError("EMERGENCY_STOP", "التداول التجريبي متوقف بزر الطوارئ.");
  }
  if (options.operatingMode === "manual" && input.approved !== true) {
    throw new PaperTradeError("APPROVAL_REQUIRED", "يتطلب هذا الأمر موافقة المستخدم في الوضع اليدوي.");
  }
  if (!["manual", "auto_paper"].includes(options.operatingMode || "manual")) {
    throw new PaperTradeError("INVALID_MODE", "وضع التشغيل غير مسموح.");
  }

  const quote = input.quote;
  if (!quote || typeof quote !== "object") {
    throw new PaperTradeError("QUOTE_UNAVAILABLE", "لا يوجد سعر سوق صالح لهذا الأصل.");
  }
  const bid = finitePositive(quote.bid, "bid");
  const ask = finitePositive(quote.ask, "ask");
  if (ask < bid) {
    throw new PaperTradeError("INVALID_QUOTE", "بيانات سعر السوق غير متسقة.");
  }
  const accountCurrency = String(options.accountCurrency || "USD").trim().toUpperCase();
  const quoteCurrency = String(quote.quoteCurrency || accountCurrency).trim().toUpperCase();
  if (quoteCurrency !== accountCurrency) {
    throw new PaperTradeError(
      "QUOTE_CURRENCY_MISMATCH",
      "عملة تسعير الأصل (" + quoteCurrency + ") لا تطابق عملة المحفظة (" + accountCurrency + "). يلزم تحويل عملات موثوق قبل التنفيذ."
    );
  }

  const nowMs = Number.isFinite(options.nowMs) ? options.nowMs : Date.now();
  const quoteTime = typeof quote.timestamp === "number"
    ? quote.timestamp
    : Date.parse(quote.timestamp);
  const maxQuoteAgeMs = Number.isFinite(options.maxQuoteAgeMs) ? options.maxQuoteAgeMs : 30000;
  if (!Number.isFinite(quoteTime) || quoteTime > nowMs + 5000 || nowMs - quoteTime > maxQuoteAgeMs) {
    throw new PaperTradeError("STALE_QUOTE", "بيانات السوق قديمة أو غير صالحة؛ لم يتم تنفيذ الأمر.");
  }

  const limitPrice = orderType === "limit" ? finitePositive(input.limitPrice, "limitPrice") : null;
  const slippageBps = Number.isFinite(options.slippageBps) ? Math.max(0, options.slippageBps) : 5;
  const feeBps = Number.isFinite(options.feeBps) ? Math.max(0, options.feeBps) : 5;
  const executable = orderType === "market" ||
    (side === "buy" ? ask <= limitPrice : bid >= limitPrice);

  if (!executable) {
    return { status: "pending", reason: "LIMIT_NOT_REACHED", symbol, side, quantity, orderType };
  }

  const rawPrice = side === "buy" ? ask : bid;
  const fillPrice = orderType === "limit"
    ? rawPrice
    : rawPrice * (side === "buy" ? 1 + slippageBps / 10000 : 1 - slippageBps / 10000);
  const notional = money(fillPrice * quantity);
  const fee = money(notional * feeBps / 10000);
  const account = options.account || {};
  const cash = Number(account.cashBalance);
  if (!Number.isFinite(cash) || cash < 0) {
    throw new PaperTradeError("INVALID_ACCOUNT", "رصيد الحساب التجريبي غير صالح.");
  }

  const positions = Array.isArray(account.positions) ? account.positions : [];
  const existing = positions.find(position =>
    String(position.symbol || "").toUpperCase() === symbol &&
    position.assetClass === assetClass
  );
  const heldQuantity = existing ? Number(existing.quantity) : 0;
  if (!Number.isFinite(heldQuantity) || heldQuantity < 0) {
    throw new PaperTradeError("INVALID_POSITION", "بيانات المركز المفتوح غير صالحة.");
  }

  const markPrice = (bid + ask) / 2;
  const equity = cash + positions.reduce((total, position) => {
    const q = Number(position.quantity);
    const p = Number(position.markPrice ?? position.averageEntryPrice);
    return total + (Number.isFinite(q) && q > 0 && Number.isFinite(p) && p > 0 ? q * p : 0);
  }, 0);
  const risk = options.riskLimits || {};
  const maxOrderNotional = Number.isFinite(risk.maxOrderNotional)
    ? risk.maxOrderNotional
    : equity * 0.05;
  const maxPositionPct = Number.isFinite(risk.maxPositionPct) ? risk.maxPositionPct : 0.20;
  const maxDailyLossPct = Number.isFinite(risk.maxDailyLossPct) ? risk.maxDailyLossPct : 0.02;
  const dailyPnlPct = Number.isFinite(account.dailyPnlPct) ? account.dailyPnlPct : 0;

  if (notional > maxOrderNotional) {
    throw new PaperTradeError("ORDER_LIMIT_EXCEEDED", "قيمة الأمر تتجاوز الحد المسموح به للمخاطر.");
  }
  if (dailyPnlPct <= -Math.abs(maxDailyLossPct)) {
    throw new PaperTradeError("DAILY_LOSS_LIMIT", "تم بلوغ حد الخسارة اليومية؛ أوقف محرك المخاطر التداول.");
  }

  if (side === "buy") {
    if (money(notional + fee) > money(cash)) {
      throw new PaperTradeError("INSUFFICIENT_CASH", "الرصيد التجريبي لا يكفي لتغطية قيمة الأمر والرسوم.");
    }
    const projectedPositionValue = (heldQuantity + quantity) * markPrice;
    if (equity > 0 && projectedPositionValue / equity > maxPositionPct) {
      throw new PaperTradeError("POSITION_LIMIT_EXCEEDED", "الأمر يتجاوز الحد الأقصى لحجم المركز.");
    }
  } else {
    if (quantity > heldQuantity) {
      throw new PaperTradeError("SHORT_SELL_DISABLED", "البيع على المكشوف غير مفعّل في المحاكاة.");
    }
  }

  return {
    status: "filled",
    symbol,
    assetClass,
    side,
    quantity,
    orderType,
    fillPrice: money(fillPrice),
    notional,
    fee,
    cashDelta: side === "buy" ? money(-(notional + fee)) : money(notional - fee),
    quoteTimestamp: new Date(quoteTime).toISOString(),
    quoteCurrency,
    execution: "paper",
    brokerConnected: false
  };
}

module.exports = { ASSET_CLASSES, PaperTradeError, evaluatePaperOrder };
