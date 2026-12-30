"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createBinanceSpotQuoteProvider } = require("../trading/binance-spot-quote-provider");
const { createMarketDataProvider } = require("../trading/market-data-provider");
const { createDemoQuoteProvider } = require("../trading/demo-quote-provider");

function response(data, ok = true) {
  return { ok, async json() { return data; } };
}

test("Binance adapter normalizes best bid and ask as public live crypto data", async () => {
  const calls = [];
  const provider = createBinanceSpotQuoteProvider({
    now: () => 1760000000000,
    fetchImpl: async url => {
      calls.push(url);
      return response({ symbol: "BTCUSDT", bidPrice: "65000.10", askPrice: "65000.20" });
    }
  });
  const quote = await provider.getQuote("BTCUSDT");
  assert.equal(quote.bid, 65000.1);
  assert.equal(quote.ask, 65000.2);
  assert.equal(quote.source, "binance_spot_rest");
  assert.equal(quote.isDemo, false);
  assert.equal(quote.timestamp, 1760000000000);
  assert.equal(quote.timestampKind, "received_at");
  assert.match(calls[0], /data-api\.binance\.vision\/api\/v3\/ticker\/bookTicker\?symbol=BTCUSDT/);
});

test("Binance adapter rejects malformed and unsuccessful market responses", async () => {
  const invalid = createBinanceSpotQuoteProvider({
    now: () => 1760000000000,
    fetchImpl: async () => response({ symbol: "BTCUSDT", bidPrice: "100", askPrice: "99" })
  });
  await assert.rejects(invalid.getQuote("BTCUSDT"), error => error.code === "INVALID_MARKET_QUOTE");

  const unavailable = createBinanceSpotQuoteProvider({
    fetchImpl: async () => response({}, false)
  });
  await assert.rejects(unavailable.getQuote("BTCUSDT"), error => error.code === "MARKET_DATA_UNAVAILABLE");
});

test("hybrid provider replaces only configured crypto symbols and labels other assets demo", async () => {
  const demo = createDemoQuoteProvider({ now: () => 1760000000000 });
  const market = createMarketDataProvider({
    env: { TRADING_CRYPTO_MARKET_DATA: "binance" },
    demoProvider: demo,
    now: () => 1760000000000,
    fetchImpl: async url => {
      const symbol = new URL(url).searchParams.get("symbol");
      const price = symbol === "BTCUSDT" ? "65000" : "3500";
      return response({ symbol, bidPrice: price, askPrice: String(Number(price) + 1) });
    }
  });
  const result = await market.listQuotes();
  assert.equal(result.provider, "mixed");
  assert.equal(result.isLive, true);
  assert.equal(result.quotes.find(item => item.symbol === "BTCUSDT").isDemo, false);
  assert.equal(result.quotes.find(item => item.symbol === "BTCUSDT").source, "binance_spot_rest");
  assert.equal(result.quotes.find(item => item.symbol === "AAPL").isDemo, true);
  assert.equal(result.providers.find(item => item.id === "binance_spot_rest").status, "active");
});

test("hybrid provider fails closed instead of replacing a failed live crypto quote with a demo price", async () => {
  const market = createMarketDataProvider({
    env: { TRADING_CRYPTO_MARKET_DATA: "binance" },
    now: () => 1760000000000,
    fetchImpl: async () => response({}, false)
  });
  const result = await market.listQuotes();
  assert.equal(result.quotes.some(item => item.symbol === "BTCUSDT"), false);
  assert.equal(result.providers.find(item => item.id === "binance_spot_rest").status, "unavailable");
  await assert.rejects(market.getQuote("BTCUSDT"), error => error.code === "MARKET_DATA_UNAVAILABLE");
});
