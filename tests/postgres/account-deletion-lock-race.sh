#!/usr/bin/env bash
set -euo pipefail

: "${PGHOST:=127.0.0.1}"
: "${PGPORT:=5432}"
: "${PGUSER:=postgres}"
: "${PGDATABASE:=kelma_test}"
export PGPASSWORD="${PGPASSWORD:-postgres}"

USER_ID="a23e4567-e89b-42d3-a456-426614174000"
CONVERSATION_ID="b23e4567-e89b-42d3-a456-426614174000"
OPERATION_ID="c23e4567-e89b-42d3-a456-426614174000"

# Session 1 obtains the per-user advisory transaction lock through the RLS
# policy and holds it while sleeping, simulating an in-flight authenticated write.
psql --set ON_ERROR_STOP=1 --command "
  begin;
  set local role authenticated;
  set local request.jwt.claim.sub = '$USER_ID';
  insert into public.conversations(id, user_id)
  values ('$CONVERSATION_ID', '$USER_ID');
  select pg_sleep(3);
  commit;
" >/tmp/kelma-write-race.log 2>&1 &
writer_pid=$!

cleanup() {
  if kill -0 "$writer_pid" 2>/dev/null; then
    kill "$writer_pid" 2>/dev/null || true
  fi
}
trap cleanup EXIT

sleep 0.5
start_ms=$(date +%s%3N)
psql --set ON_ERROR_STOP=1 --command "
  set role service_role;
  select * from public.kelma_begin_account_deletion(
    '$OPERATION_ID', '$USER_ID', repeat('b', 64)
  );
" >/tmp/kelma-delete-race.log 2>&1
end_ms=$(date +%s%3N)
wait "$writer_pid"
trap - EXIT

elapsed_ms=$((end_ms - start_ms))
if (( elapsed_ms < 1500 )); then
  echo "Deletion start did not wait for the in-flight write (waited ${elapsed_ms}ms)." >&2
  cat /tmp/kelma-write-race.log /tmp/kelma-delete-race.log >&2
  exit 1
fi

# Once deletion has acquired the lock and committed its journal row, the next
# authenticated write for that user must be denied.
if psql --set ON_ERROR_STOP=1 --command "
  set role authenticated;
  set request.jwt.claim.sub = '$USER_ID';
  insert into public.conversations(id, user_id)
  values ('d23e4567-e89b-42d3-a456-426614174000', '$USER_ID');
" >/tmp/kelma-post-delete-write.log 2>&1; then
  echo "Authenticated write unexpectedly succeeded after deletion began." >&2
  exit 1
fi

echo "advisory lock race check passed (deletion waited ${elapsed_ms}ms for in-flight write)"

# Reverse race: deletion obtains the lock first; a concurrent writer must wait
# for the journal commit and then be rejected by the restrictive RLS policy.
DELETE_FIRST_USER_ID="e23e4567-e89b-42d3-a456-426614174000"
DELETE_FIRST_OPERATION_ID="f23e4567-e89b-42d3-a456-426614174000"

psql --set ON_ERROR_STOP=1 --command "
  begin;
  set local role service_role;
  select * from public.kelma_begin_account_deletion(
    '$DELETE_FIRST_OPERATION_ID', '$DELETE_FIRST_USER_ID', repeat('c', 64)
  );
  select pg_sleep(3);
  commit;
" >/tmp/kelma-delete-first.log 2>&1 &
delete_pid=$!

sleep 0.5
writer_start_ms=$(date +%s%3N)
if psql --set ON_ERROR_STOP=1 --command "
  set role authenticated;
  set request.jwt.claim.sub = '$DELETE_FIRST_USER_ID';
  insert into public.conversations(id, user_id)
  values ('a23e4567-e89b-42d3-a456-426614174001', '$DELETE_FIRST_USER_ID');
" >/tmp/kelma-writer-after-delete-start.log 2>&1; then
  writer_status=0
else
  writer_status=$?
fi
writer_end_ms=$(date +%s%3N)
wait "$delete_pid"
writer_wait_ms=$((writer_end_ms - writer_start_ms))

if (( writer_status == 0 )); then
  echo "Authenticated write unexpectedly succeeded when deletion acquired the lock first." >&2
  cat /tmp/kelma-delete-first.log /tmp/kelma-writer-after-delete-start.log >&2
  exit 1
fi
if (( writer_wait_ms < 1500 )); then
  echo "Writer did not wait for the deletion transaction (waited ${writer_wait_ms}ms)." >&2
  cat /tmp/kelma-delete-first.log /tmp/kelma-writer-after-delete-start.log >&2
  exit 1
fi

echo "reverse advisory lock race check passed (writer waited ${writer_wait_ms}ms and was denied)"
