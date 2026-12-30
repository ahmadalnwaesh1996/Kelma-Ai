# Kelma AI Trading — Market Data

## Provider configuration

Market data providers are configured on the backend only. Never put provider credentials in browser code or commit secrets to Git.

- Default: `simulated_demo`. Every displayed quote is synthetic and labeled as demo data.
- Optional public crypto feed: set `TRADING_CRYPTO_MARKET_DATA=binance` on the test backend service to enable the Binance Spot public market-data adapter.
- The Binance adapter currently supports only `BTCUSDT` and `ETHUSDT` and uses the public market-data-only REST endpoint. It does not use API credentials and does not connect to a trading account.
- Other asset classes remain synthetic demo data until a separately configured provider is implemented and tested.

## Execution safeguards

- The quote source, venue, quote currency, and server receipt time are stored with each paper fill.
- Binance REST book-ticker responses do not provide an exchange event timestamp in this endpoint. The adapter records the time the backend received the response and marks it as `received_at`; the engine still rejects stale received quotes.
- The paper account is denominated in USD. Binance pairs quoted in USDT are displayed as live market data but paper orders are rejected until a trusted USDT/USD conversion path is implemented.
- If the live provider fails for a supported symbol, the system does not silently replace that symbol with a synthetic quote.
- This integration is market-data-only. It does not add broker connectivity, live order placement, or real-money trading.

## Activation

Do not enable the provider on Production. Validate the adapter and UI on the `auth-integration` preview and the `kelma-ai-test` backend first. The environment variable is intentionally not enabled by this code change.
