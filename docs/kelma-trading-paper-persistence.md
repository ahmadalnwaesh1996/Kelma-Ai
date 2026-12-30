# Kelma AI paper-trading persistence (preview)

This implementation is intentionally staged. It does not enable persistent trading until the database migration is explicitly approved and applied.

## Runtime modes

- Default: `TRADING_PERSISTENCE_MODE=memory` (or unset). The existing in-memory preview store remains active and continues to report `persistence: memory_only`.
- Persistent preview: set `TRADING_PERSISTENCE_MODE=supabase` on the Render test service only, and only after the migration below has been applied to the intended test database.
- Any missing/invalid database credential in persistent mode fails closed. There is no fallback to memory, because silently switching stores could make balances appear to disappear.

The server uses `SUPABASE_SECRET_KEY` when configured, with the existing `SUPABASE_SERVICE_ROLE_KEY` as a compatibility fallback. These credentials remain server-side and are never sent to the browser.

## Database contract

Migration: `supabase/migrations/20261230000000_kelma_trading_paper_foundation.sql`

Backend-only RPC functions:

- `public.kelma_paper_load_account(p_user_id uuid)`
- `public.kelma_paper_commit_state(p_user_id uuid, p_expected_version bigint, p_state jsonb, p_order jsonb, p_ledger_entries jsonb)`

Both functions use `SECURITY INVOKER`, an empty `search_path`, and explicit EXECUTE grants for `service_role` only. Trading tables stay in the unexposed `private` schema. Public browser roles receive no table access or RPC execution.

The commit function locks the account row, checks the expected state version, checks order idempotency, and writes the account snapshot, normalized positions, optional order, and ledger entries in one database transaction. A version conflict is returned to the server so it can reload and retry.

## Accounting and reset

- Each user receives one paper account with USD 10,000 initial cash.
- Filled orders write a trade debit/credit and a separate fee ledger entry.
- Order idempotency is enforced by a unique key per account.
- Reset restores USD 10,000 and clears open positions while retaining the normalized order history and an append-only reset ledger event.
- Ledger rows are not granted UPDATE or DELETE to `service_role`.

## Safe activation sequence

1. Review and approve the migration separately.
2. Apply it only to the intended test Supabase project.
3. Verify the six private tables and both RPC functions exist and inspect Supabase security advisors.
4. Set `TRADING_PERSISTENCE_MODE=supabase` on Render `kelma-ai-test` only.
5. Test account creation, concurrent order submissions, duplicate idempotency keys, restart recovery, reset, and cross-user isolation.
6. Keep production and live-broker execution disabled until separately reviewed and explicitly approved.

No migration has been applied by this code change. No live broker adapter or live order route is included.
