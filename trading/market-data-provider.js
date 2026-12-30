"use strict";

const { createDemoQuoteProvider } = require("./demo-quote-provider");
const { createBinanceSpotQuoteProvider } = require("./binance-spot-quote-provider");

function createMarketDataProvider(options = {}) {
  const env = options.env || process.env;
  const demoProvider = options.demoProvider || createDemoQuoteProvider({ now: options.now });
  const liveProviders = [];
  if (String(env.TRADING_CRYPTO_MARKET_DATA || "").trim().toLowerCase() === "binance") {
    liveProviders.push(createBinanceSpotQuoteProvider({
      fetchImpl: options.fetchImpl,
      now: options.now,
      timeoutMs: options.timeoutMs,
      cacheTtlMs: options.cacheTtlMs,
      baseUrl: options.binanceBaseUrl
    }));
  }

  function providerFor(symbol) {
    return liveProviders.find(provider => provider.supportsSymbol(symbol));
  }

  async function getQuote(symbol) {
    const liveProvider = providerFor(symbol);
    if (liveProvider) return liveProvider.getQuote(symbol);
    const demoQuote = await demoProvider.getQuote(symbol);
    if (!demoQuote) {
      const error = new Error("الأصل غير مدرج في مصادر الأسعار المتاحة.");
      error.code = "QUOTE_UNAVAILABLE";
      error.status = 404;
      throw error;
    }
    return demoQuote;
  }

  async function listQuotes() {
    const demoQuotes = await demoProvider.listQuotes();
    const quotes = [];
    const providerStatuses = [{
      id: "simulated_demo",
      label: "أسعار اصطناعية تجريبية",
      status: "active",
      isLive: false,
      assetClasses: ["equity", "forex", "crypto", "commodity", "index", "future", "option"]
    }];

    for (const demoQuote of demoQuotes) {
      const liveProvider = providerFor(demoQuote.symbol);
      if (!liveProvider) {
        quotes.push(demoQuote);
        continue;
      }
      try {
        const liveQuote = await liveProvider.getQuote(demoQuote.symbol);
        if (liveQuote) quotes.push(liveQuote);
      } catch (_error) {
        // Never silently substitute a synthetic quote for a failed live feed.
      }
    }

    for (const provider of liveProviders) {
      const supported = provider.getSupportedSymbols();
      const activeCount = quotes.filter(quote => quote.source === provider.id).length;
      providerStatuses.push({
        id: provider.id,
        label: provider.label,
        status: activeCount === supported.length ? "active" : activeCount > 0 ? "degraded" : "unavailable",
        isLive: true,
        assetClasses: provider.assetClasses,
        supportedSymbols: supported,
        availableSymbols: activeCount
      });
    }

    const hasLive = quotes.some(quote => quote.isDemo === false);
    const hasDemo = quotes.some(quote => quote.isDemo === true);
    const provider = hasLive && hasDemo ? "mixed" : hasLive ? "live_market_data" : "simulated_demo";
    const label = hasLive && hasDemo
      ? "بيانات مباشرة للعملات الرقمية وأسعار تجريبية لبقية الأسواق"
      : hasLive
        ? "بيانات سوق مباشرة"
        : "أسعار اصطناعية تجريبية";

    return {
      provider,
      label,
      isLive: hasLive,
      providers: providerStatuses,
      quotes: quotes.map(quote => ({
        symbol: quote.symbol,
        name: quote.name,
        assetClass: quote.assetClass,
        bid: quote.bid,
        ask: quote.ask,
        price: (quote.bid + quote.ask) / 2,
        timestamp: quote.timestamp,
        timestampKind: quote.timestampKind || "synthetic",
        source: quote.source,
        venue: quote.venue || null,
        quoteCurrency: quote.quoteCurrency || null,
        isDemo: quote.isDemo === true
      }))
    };
  }

  return Object.freeze({
    mode: liveProviders.length ? "mixed" : "simulated_demo",
    getQuote,
    listQuotes,
    getProviderStatuses: async () => (await listQuotes()).providers
  });
}

module.exports = { createMarketDataProvider };
