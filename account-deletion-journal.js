"use strict";
const { randomBytes, randomUUID, createHash, timingSafeEqual } = require("node:crypto");

const USER_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const OPERATION_ID_RE = USER_ID_RE;
const CAPABILITY_RE = /^[A-Za-z0-9_-]{40,}$/;
const STAGES = Object.freeze(["requested", "storage_cleanup", "data_cleanup", "auth_deletion", "completed"]);
const NEXT_STAGE = Object.freeze({
  requested: "storage_cleanup",
  storage_cleanup: "data_cleanup",
  data_cleanup: "auth_deletion",
  auth_deletion: "completed"
});
const NEXT_STAGE = Object.freeze({
  requested: "storage_cleanup",
  storage_cleanup: "data_cleanup",
  data_cleanup: "auth_deletion",
  auth_deletion: "completed"
});

class AccountDeletionJournalError extends Error {
  constructor(stage, message, status = 502) {
    super(message);
    this.name = "AccountDeletionJournalError";
    this.stage = stage;
    this.status = status;
  }
}

function hashCapability(token) {
  if (typeof token !== "string" || !CAPABILITY_RE.test(token)) {
    throw new AccountDeletionJournalError("CAPABILITY", "Invalid deletion capability.", 401);
  }
  return createHash("sha256").update(token, "utf8").digest("hex");
}

function capabilityMatches(expectedHash, token) {
  if (typeof expectedHash !== "string" || !/^[0-9a-f]{64}$/.test(expectedHash)) return false;
  let actual;
  try { actual = Buffer.from(hashCapability(token), "hex"); } catch { return false; }
  const expected = Buffer.from(expectedHash, "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function createAccountDeletionJournal({ supabaseUrl, serviceRoleKey, fetchImpl = fetch }) {
  const base = String(supabaseUrl || "").replace(/\/+$/, "");
  const secret = String(serviceRoleKey || "");
  if (!base || !secret || typeof fetchImpl !== "function") {
    throw new TypeError("Account deletion journal configuration is incomplete.");
  }

  async function rpc(name, body) {
    let response;
    try {
      response = await fetchImpl(base + "/rest/v1/rpc/" + name, {
        method: "POST",
        headers: {
          apikey: secret,
          Authorization: "Bearer " + secret,
          "Content-Type": "application/json",
          "Cache-Control": "no-store"
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(12000)
      });
    } catch {
      throw new AccountDeletionJournalError(name, "Deletion journal request failed.");
    }
    if (!response.ok) {
      throw new AccountDeletionJournalError(name, "Deletion journal returned an unsuccessful response.");
    }
    try { return await response.json(); } catch {
      throw new AccountDeletionJournalError(name, "Deletion journal response was invalid.");
    }
  }

  async function begin(userId) {
    if (!USER_ID_RE.test(String(userId || ""))) {
      throw new AccountDeletionJournalError("VALIDATION", "Invalid account identifier.", 400);
    }
    const operationId = randomUUID();
    const capability = randomBytes(32).toString("base64url");
    const capabilityHash = hashCapability(capability);
    const rows = await rpc("kelma_begin_account_deletion", {
      p_operation_id: operationId,
      p_user_id: userId,
      p_capability_hash: capabilityHash
    });
    if (!Array.isArray(rows) || rows.length !== 1 ||
        !OPERATION_ID_RE.test(String(rows[0]?.operation_id || "")) ||
        !STAGES.includes(rows[0]?.stage)) {
      throw new AccountDeletionJournalError("BEGIN", "Deletion journal did not confirm the operation.");
    }
    return {
      operationId: rows[0].operation_id,
      capability,
      stage: rows[0].stage,
      attemptCount: Number(rows[0].attempt_count) || 0
    };
  }

  async function get(operationId, capability) {
    if (!OPERATION_ID_RE.test(String(operationId || ""))) {
      throw new AccountDeletionJournalError("VALIDATION", "Invalid deletion operation.", 400);
    }
    const capabilityHash = hashCapability(capability);
    const rows = await rpc("kelma_get_account_deletion", {
      p_operation_id: operationId,
      p_capability_hash: capabilityHash
    });
    if (!Array.isArray(rows) || rows.length !== 1 || !STAGES.includes(rows[0]?.stage)) {
      throw new AccountDeletionJournalError("NOT_FOUND", "Deletion operation was not found.", 404);
    }
    return rows[0];
  }

  async function getWorker(operationId, capability) {
    if (!OPERATION_ID_RE.test(String(operationId || ""))) {
      throw new AccountDeletionJournalError("VALIDATION", "Invalid deletion operation.", 400);
    }
    const rows = await rpc("kelma_get_account_deletion_worker", {
      p_operation_id: operationId,
      p_capability_hash: hashCapability(capability)
    });
    if (!Array.isArray(rows) || rows.length !== 1 ||
        rows[0]?.operation_id !== operationId ||
        !USER_ID_RE.test(String(rows[0]?.user_id || "")) ||
        !STAGES.includes(rows[0]?.stage)) {
      throw new AccountDeletionJournalError("NOT_FOUND", "Deletion operation was not found.", 404);
    }
    return rows[0];
  }

  async function getWorker(operationId, capability) {
    if (!OPERATION_ID_RE.test(String(operationId || ""))) {
      throw new AccountDeletionJournalError("VALIDATION", "Invalid deletion operation.", 400);
    }
    const rows = await rpc("kelma_get_account_deletion_worker", {
      p_operation_id: operationId,
      p_capability_hash: hashCapability(capability)
    });
    if (!Array.isArray(rows) || rows.length !== 1 ||
        rows[0]?.operation_id !== operationId ||
        !USER_ID_RE.test(String(rows[0]?.user_id || "")) ||
        !STAGES.includes(rows[0]?.stage)) {
      throw new AccountDeletionJournalError("NOT_FOUND", "Deletion operation was not found.", 404);
    }
    return rows[0];
  }

  async function advance(operationId, capability, expectedStage, nextStage) {
    if (NEXT_STAGE[expectedStage] !== nextStage) {
      throw new AccountDeletionJournalError("TRANSITION", "Invalid deletion stage transition.", 400);
    }
    const result = await rpc("kelma_advance_account_deletion", {
      p_operation_id: operationId,
      p_capability_hash: hashCapability(capability),
      p_expected_stage: expectedStage,
      p_next_stage: nextStage
    });
    if (result !== true) {
      throw new AccountDeletionJournalError("TRANSITION", "Deletion stage changed or capability was rejected.", 409);
    }
    return true;
  }

  async function recordFailure(operationId, capability, errorStage) {
    const result = await rpc("kelma_record_account_deletion_failure", {
      p_operation_id: operationId,
      p_capability_hash: hashCapability(capability),
      p_error_stage: String(errorStage || "UNKNOWN").slice(0, 40)
    });
    if (result !== true) {
      throw new AccountDeletionJournalError("FAILURE_RECORD", "Deletion failure could not be recorded.", 409);
    }
    return true;
  }

  return { begin, get, getWorker, advance, recordFailure };
}

module.exports = {
  STAGES,
  AccountDeletionJournalError,
  hashCapability,
  capabilityMatches,
  createAccountDeletionJournal
};
