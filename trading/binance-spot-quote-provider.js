"use strict";

const SUPPORTED_SYMBOLS = Object.freeze({
  BTCUSDT: "Bitcoin / Tether",
  ETHUSDT: "Ethereum / Tether"
});

function positive(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

function createBinanceSpotQuoteProvider(options = {}) {
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const now = typeof options.now === "function" ? options.now : () => Date.now();
  const timeoutMs = Number.isFinite(options.timeoutMs) ? Math.max(1000, options.timeoutMs) : 5000;
  const cacheTtlMs = Number.isFinite(options.cacheTtlMs) ? Math.max(0, options.cacheTtlMs) : 1000;
  const baseUrl = options.baseUrl || "https://data-api.binance.vision";
  const cache = new Map();

  if (typeof fetchImpl !== "function") {
    throw new TypeError("A fetch implementation is required for Binance market data.");
  }

  async function getQuote(symbol) {
    const key = String(symbol || "").trim().toUpperCase();
    if (!Object.prototype.hasOwnProperty.call(SUPPORTED_SYMBOLS, key)) return null;

    const cached = cache.get(key);
    const currentTime = now();
    if (cached && currentTime - cached.timestamp <= cacheTtlMs) return cached;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const url = new URL("/api/v3/ticker/bookTicker", baseUrl);
      url.searchParams.set("symbol", key);
      const response = await fetchImpl(url.toString(), {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: controller.signal
      });
      if (!response || !response.ok) {
        const error = new Error("تعذر جلب دفتر أسعار Binance.");
        error.code = "MARKET_DATA_UNAVAILABLE";
        throw error;
      }

      const data = await response.json();
      const bid = positive(data && data.bidPrice);
      const ask = positive(data && data.askPrice);
      if (!data || data.symbol !== key || bid === null || ask === null || ask < bid) {
        const error = new Error("أعاد مزود السوق بيانات سعر غير صالحة.");
        error.code = "INVALID_MARKET_QUOTE";
        throw error;
      }

      const receivedAt = now();
      const quote = Object.freeze({
        symbol: key,
        name: SUPPORTED_SYMBOLS[key],
        assetClass: "crypto",
        bid,
        ask,
        timestamp: receivedAt,
        timestampKind: "received_at",
        source: "binance_spot_rest",
        venue: "Binance Spot",
        quoteCurrency: "USDT",
        isDemo: false
      });
      cache.set(key, quote);
      return quote;
    } catch (error) {
      if (error && error.name === "AbortError") {
        const timeoutError = new Error("انتهت مهلة الاتصال بمصدر أسعار العملات الرقمية.");
        timeoutError.code = "MARKET_DATA_TIMEOUT";
        throw timeoutError;
      }
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  return Object.freeze({
    id: "binance_spot_rest",
    label: "Binance Spot public market data",
    assetClasses: ["crypto"],
    supportsSymbol(symbol) {
      return Object.prototype.hasOwnProperty.call(SUPPORTED_SYMBOLS, String(symbol || "").trim().toUpperCase());
    },
    async getQuote(symbol) { return getQuote(symbol); },
    async listQuotes() {
      const results = await Promise.allSettled(Object.keys(SUPPORTED_SYMBOLS).map(getQuote));
      return results.filter(item => item.status === "fulfilled" && item.value).map(item => item.value);
    },
    getSupportedSymbols() { return Object.keys(SUPPORTED_SYMBOLS); }
  });
}

module.exports = { SUPPORTED_SYMBOLS, createBinanceSpotQuoteProvider };
