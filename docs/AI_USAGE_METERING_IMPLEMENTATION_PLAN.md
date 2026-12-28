# AI Usage Metering — Implementation Plan

Status: review only. This document does not authorize a database migration, provider logging, deployment, or UI changes.

## Verified current state

- `provider-usage-record.js` normalizes Gemini, Groq, and OpenRouter usage metadata into a privacy-minimized record.
- Its tests cover provider field mapping, fallback metadata, OpenRouter-reported cost validation, invalid counts, and exclusion of prompts/completions/secrets.
- The helper is currently isolated: `server.js`, `provider-adapters.js`, and `ai-provider-fallback.js` do not yet call it.
- Gemini non-streaming currently returns answer text only; its `usageMetadata` is not propagated.
- Gemini streaming parses SSE text deltas but does not retain final-chunk `usageMetadata`.
- Groq and OpenRouter adapters return answer text only. OpenRouter may issue a second request after an output-budget exhaustion; each HTTP attempt must be measured separately.
- Fallback orchestration can call multiple models/providers, so recording only the final answer would undercount actual usage.

## Proposed integration boundary

1. Keep provider adapters backward-compatible: continue returning the same answer strings and preserve the existing HTTP/SSE response contract.
2. Add an optional, non-blocking usage observer at the provider-call boundary. It must receive only sanitized provider/model/attempt/status/timing/usage fields; never prompts, completions, image payloads, headers, credentials, or raw provider errors.
3. Emit one event for every external provider HTTP attempt, including fallback and OpenRouter retry attempts. Missing provider usage must be represented as unknown/null, never as zero.
4. For Gemini streaming, retain the latest valid `usageMetadata` seen in SSE events and emit it when the stream ends. If the stream fails after partial output, emit an incomplete/failed attempt when metadata exists.
5. Treat provider-reported cost as authoritative only when supplied by the provider (currently the helper supports OpenRouter's numeric `usage.cost`). Otherwise calculate a clearly labeled estimate using a versioned pricing table; do not silently mix estimates and reported costs.
6. The observer must not delay or fail the user response. Persistence should be queued or otherwise isolated from the response path, with bounded failure handling.

## Proposed persistence controls — approval required

- Use a dedicated table, not `developer_system_logs` or `developer_search_runs`.
- Enable RLS and grant access only to the server's `service_role`; no `anon` or `authenticated` access.
- Avoid storing user IDs unless a demonstrated reporting requirement needs them. Prefer a random request identifier; if per-account aggregation is essential, use a keyed pseudonymous identifier.
- Never store conversation text, search queries, URLs, page content, uploaded files, API keys, authorization headers, or raw error messages.
- Retention: 90 days is a proposed starting point only and is not approved. Confirm the retention period and deletion schedule before creating a migration.
- Define a scheduled purge process and verify it operationally before enabling writes.

## Acceptance tests before any database migration

- Unit tests for Gemini, Groq, and OpenRouter usage extraction.
- Tests proving every fallback/retry HTTP attempt produces a separate event.
- Tests for Gemini streaming metadata on the final chunk and partial-stream failure.
- Tests proving usage-observer failures cannot alter answer text, status codes, or SSE framing.
- Privacy tests proving no prompt, completion, image payload, secret, or raw provider error reaches the observer.
- Database tests for RLS, service-role-only access, retention purge, and request correlation.
- End-to-end test on the isolated test branch/environment only.

## Explicitly out of scope

- No database table or migration.
- No changes to the production branch, `auth-integration`, Render, Cloudflare deployment, UI, buttons, or user-facing response formats.
- No domain purchase or API-key changes.


## Search-provider usage implementation status

- Tavily Search requests now request `include_usage: true` and capture provider-reported credits when returned.
- Exa Search captures `costDollars.total` from the response as provider-reported USD cost.
- Each provider/key-rotation HTTP attempt is emitted separately with a random request correlation ID, attempt number, status, duration, and result count.
- Failed attempts keep unknown credits/cost as null; they are never represented as zero.
- Sanitized provider usage is stored in the existing `developer_search_runs.metrics.providerUsage` JSONB field. It contains no query text, URLs, titles, page text, API keys, or raw provider responses.
- Existing table RLS and service-role-only grants were rechecked. No schema change or migration is required for this JSONB extension.
- This remains a test-branch change. No deployment, merge, UI change, or production write was performed.
