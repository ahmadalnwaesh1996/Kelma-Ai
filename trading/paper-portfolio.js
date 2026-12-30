"use strict";

(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.KelmaPaperPortfolio = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const INITIAL_CASH = 10000;
  const QUOTES = [
    { symbol: "AAPL", name: "Apple", assetClass: "equity", price: 189.4, changePct: 0.82, currency: "USD" },
    { symbol: "MSFT", name: "Microsoft", assetClass: "equity", price: 421.2, changePct: 0.46, currency: "USD" },
    { symbol: "NVDA", name: "NVIDIA", assetClass: "equity", price: 138.7, changePct: -0.31, currency: "USD" },
    { symbol: "BTCUSD", name: "Bitcoin", assetClass: "crypto", price: 93400, changePct: 1.24, currency: "USD" },
    { symbol: "ETHUSD", name: "Ethereum", assetClass: "crypto", price: 3480, changePct: 0.64, currency: "USD" },
    { symbol: "EURUSD", name: "EUR / USD", assetClass: "forex", price: 1.042, changePct: -0.12, currency: "USD" },
    { symbol: "XAUUSD", name: "Gold", assetClass: "commodity", price: 2630, changePct: 0.38, currency: "USD" },
    { symbol: "US500", name: "S&P 500", assetClass: "index", price: 6050, changePct: 0.21, currency: "USD" },
    { symbol: "USOIL", name: "Crude Oil", assetClass: "future", price: 70.4, changePct: -0.55, currency: "USD" },
    { symbol: "SPY-OPT", name: "SPY Option (demo)", assetClass: "option", price: 5.25, changePct: 0.18, currency: "USD" }
  ];

  function round(value) { return Math.round((value + Number.EPSILON) * 10000) / 10000; }
  function createAccount() {
    return { version: 1, initialCash: INITIAL_CASH, cash: INITIAL_CASH, positions: [], orders: [], createdAt: new Date().toISOString(), mode: "manual", emergencyStop: false };
  }
  function snapshot(account) {
    const positions = (account.positions || []).map(position => {
      const quote = QUOTES.find(item => item.symbol === position.symbol);
      const price = quote ? quote.price : position.averagePrice;
      return { ...position, price, marketValue: round(position.quantity * price), unrealizedPnl: round((price - position.averagePrice) * position.quantity) };
    });
    const equity = round(Number(account.cash) + positions.reduce((sum, item) => sum + item.marketValue, 0));
    const realizedPnl = round((account.orders || []).reduce((sum, order) => sum + (order.realizedPnl || 0), 0));
    return { cash: round(account.cash), equity, positions, realizedPnl, unrealizedPnl: round(positions.reduce((sum, item) => sum + item.unrealizedPnl, 0)), orders: account.orders || [] };
  }
  function placeOrder(account, input) {
    if (!account || !input) throw new Error("بيانات المحاكاة غير مكتملة.");
    if (account.emergencyStop) throw new Error("زر إيقاف الطوارئ مفعّل.");
    const quote = QUOTES.find(item => item.symbol === input.symbol);
    if (!quote) throw new Error("الأصل غير موجود في قائمة الأسعار التجريبية.");
    const quantity = Number(input.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1000000) throw new Error("أدخل كمية صحيحة أكبر من صفر.");
    if (!["buy", "sell"].includes(input.side)) throw new Error("نوع الأمر غير صحيح.");
    if (account.mode === "manual" && input.approved !== true) throw new Error("يلزم اعتماد الأمر في الوضع اليدوي.");
    const position = account.positions.find(item => item.symbol === quote.symbol);
    const held = position ? position.quantity : 0;
    const executionPrice = round(quote.price * (input.side === "buy" ? 1.0005 : 0.9995));
    const notional = round(executionPrice * quantity);
    const fee = round(notional * 0.0005);
    const before = snapshot(account);
    if (notional > before.equity * 0.05) throw new Error("قيمة الأمر تتجاوز 5% من قيمة المحفظة في هذا النموذج التجريبي.");
    if (input.side === "buy") {
      if (notional + fee > account.cash) throw new Error("الرصيد التجريبي لا يكفي.");
      const currentValue = held * quote.price;
      if ((currentValue + quantity * quote.price) / Math.max(1, before.equity) > 0.20) throw new Error("الأمر يتجاوز حد تركّز المركز البالغ 20%.");
      if (position) {
        position.averagePrice = round(((position.averagePrice * held) + executionPrice * quantity) / (held + quantity));
        position.quantity = round(held + quantity);
      } else {
        account.positions.push({ symbol: quote.symbol, name: quote.name, assetClass: quote.assetClass, quantity, averagePrice: executionPrice });
      }
      account.cash = round(account.cash - notional - fee);
    } else {
      if (quantity > held) throw new Error("البيع يتجاوز الكمية المملوكة؛ البيع على المكشوف غير متاح.");
      const realizedPnl = round((executionPrice - position.averagePrice) * quantity - fee);
      position.quantity = round(held - quantity);
      if (position.quantity <= 0.00000001) account.positions = account.positions.filter(item => item.symbol !== quote.symbol);
      account.cash = round(account.cash + notional - fee);
      input.realizedPnl = realizedPnl;
    }
    const order = {
      id: "P-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7),
      symbol: quote.symbol, name: quote.name, assetClass: quote.assetClass,
      side: input.side, quantity, price: executionPrice, notional, fee,
      status: "filled", execution: "paper", createdAt: new Date().toISOString(),
      realizedPnl: input.realizedPnl || 0
    };
    account.orders.unshift(order);
    account.orders = account.orders.slice(0, 100);
    return { account, order, summary: snapshot(account) };
  }
  return { INITIAL_CASH, QUOTES, createAccount, snapshot, placeOrder };
});
