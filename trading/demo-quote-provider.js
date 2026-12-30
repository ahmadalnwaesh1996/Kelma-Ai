"use strict";

// Fixed reference prices for interface and engine integration tests only.
// These are synthetic demo values, not live or delayed market data.
const DEMO_INSTRUMENTS = Object.freeze({
  AAPL: { name: "Apple", assetClass: "equity", mid: 189.4 },
  MSFT: { name: "Microsoft", assetClass: "equity", mid: 421.2 },
  NVDA: { name: "NVIDIA", assetClass: "equity", mid: 138.7 },
  BTCUSD: { name: "Bitcoin / USD (demo)", assetClass: "crypto", mid: 93400 },
  ETHUSD: { name: "Ethereum / USD (demo)", assetClass: "crypto", mid: 3480 },
  BTCUSDT: { name: "Bitcoin / Tether", assetClass: "crypto", mid: 93400 },
  ETHUSDT: { name: "Ethereum / Tether", assetClass: "crypto", mid: 3480 },
  EURUSD: { name: "EUR / USD", assetClass: "forex", mid: 1.042 },
  XAUUSD: { name: "Gold", assetClass: "commodity", mid: 2630 },
  US500: { name: "S&P 500", assetClass: "index", mid: 6050 },
  USOIL: { name: "Crude Oil", assetClass: "future", mid: 70.4 },
  "SPY-OPT": { name: "SPY Option (demo)", assetClass: "option", mid: 5.25 }
});

function createDemoQuoteProvider(options = {}) {
  const now = typeof options.now === "function" ? options.now : () => Date.now();
  const spreadBps = Number.isFinite(options.spreadBps) ? Math.max(0, options.spreadBps) : 2;

  function getQuoteSync(symbol) {
    const key = String(symbol || "").trim().toUpperCase();
    const instrument = DEMO_INSTRUMENTS[key];
    if (!instrument) return null;
    const halfSpread = spreadBps / 20000;
    return {
      symbol: key,
      name: instrument.name,
      assetClass: instrument.assetClass,
      bid: instrument.mid * (1 - halfSpread),
      ask: instrument.mid * (1 + halfSpread),
      timestamp: now(),
      source: "simulated_demo",
      isDemo: true
    };
  }

  return Object.freeze({
    getQuoteSync,
    async getQuote(symbol) { return getQuoteSync(symbol); },
    async listQuotes() {
      return Object.keys(DEMO_INSTRUMENTS).map(symbol => getQuoteSync(symbol));
    }
  });
}

module.exports = { DEMO_INSTRUMENTS, createDemoQuoteProvider };
