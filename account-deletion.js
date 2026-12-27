"use strict";
const USER_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PAGE_SIZE = 1000;
const DELETE_BATCH_SIZE = 1000;
const MAX_OBJECTS = 100000;
const MAX_DEPTH = 6;
const MAX_FOLDERS = 10000;

class AccountDeletionError extends Error {
  constructor(stage, message) { super(message); this.name = "AccountDeletionError"; this.stage = stage; }
}
function readJwtAuthTime(token) {
  if (typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const value = Number(JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"))?.auth_time);
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch { return null; }
}
function isRecentAuthToken(token, nowMs = Date.now(), maxAgeMs = 10 * 60 * 1000) {
  const seconds = readJwtAuthTime(token), now = Number(nowMs), age = Number(maxAgeMs);
  if (!seconds || !Number.isFinite(now) || !Number.isFinite(age) || age <= 0) return false;
  const authenticatedAt = seconds * 1000;
  return authenticatedAt <= now + 60 * 1000 && now - authenticatedAt <= age;
}
function isAccountDeletionConfirmationValid(body, accountEmail) {
  const submitted = String(body?.email || "").trim().toLowerCase();
  const expected = String(accountEmail || "").trim().toLowerCase();
  return body?.confirmation === "DELETE" && Boolean(expected) && submitted === expected;
}
function createAccountDeletionService({ supabaseUrl, serviceRoleKey, fetchImpl = fetch, bucket = "kelma-attachments" }) {
  const base = String(supabaseUrl || "").replace(/\/+$/, "");
  const secret = String(serviceRoleKey || "");
  if (!base || !secret || typeof fetchImpl !== "function") throw new TypeError("Account deletion service configuration is incomplete.");
  const authHeaders = extra => ({ apikey: secret, Authorization: "Bearer " + secret, ...extra });

  async function listFolder(prefix, depth, output, folderCounter) {
    if (depth > MAX_DEPTH) throw new AccountDeletionError("STORAGE_LIST", "Storage folder depth exceeded the safe limit.");
    folderCounter.count++;
    if (folderCounter.count > MAX_FOLDERS) throw new AccountDeletionError("STORAGE_LIMIT", "Account Storage contains too many folders to delete safely.");
    let offset = 0;
    while (true) {
      let response;
      try {
        response = await fetchImpl(base + "/storage/v1/object/list/" + encodeURIComponent(bucket), {
          method: "POST", headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ prefix, limit: PAGE_SIZE, offset, sortBy: { column: "name", order: "asc" } }),
          signal: AbortSignal.timeout(15000)
        });
      } catch { throw new AccountDeletionError("STORAGE_LIST", "Storage listing request failed."); }
      if (!response.ok) throw new AccountDeletionError("STORAGE_LIST", "Storage listing returned an unsuccessful response.");
      let entries;
      try { entries = await response.json(); } catch { throw new AccountDeletionError("STORAGE_LIST", "Storage listing response was invalid."); }
      if (!Array.isArray(entries)) throw new AccountDeletionError("STORAGE_LIST", "Storage listing response was not a list.");

      for (const entry of entries) {
        const name = typeof entry?.name === "string" ? entry.name : "";
        if (!name || name === "." || name === ".." || /[\\/]/.test(name)) {
          throw new AccountDeletionError("STORAGE_LIST", "Storage returned an unsafe object name.");
        }
        const path = prefix + name;
        const isFile = Boolean(entry?.id) || Boolean(entry?.metadata && typeof entry.metadata === "object");
        if (isFile) {
          output.push(path);
          if (output.length > MAX_OBJECTS) throw new AccountDeletionError("STORAGE_LIMIT", "Account storage exceeds the safe deletion limit.");
        } else {
          await listFolder(path + "/", depth + 1, output, folderCounter);
        }
      }
      if (entries.length < PAGE_SIZE) break;
      offset += entries.length;
    }
  }

  async function listOwnedStoragePaths(userId) {
    if (!USER_ID_RE.test(String(userId || ""))) throw new AccountDeletionError("VALIDATION", "Invalid account identifier.");
    const paths = [];
    await listFolder(userId + "/", 0, paths, { count: 0 });
    return [...new Set(paths)];
  }

  async function removeStoragePaths(paths) {
    for (let offset = 0; offset < paths.length; offset += DELETE_BATCH_SIZE) {
      const batch = paths.slice(offset, offset + DELETE_BATCH_SIZE);
      let response;
      try {
        response = await fetchImpl(base + "/storage/v1/object/" + encodeURIComponent(bucket), {
          method: "DELETE", headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ prefixes: batch }), signal: AbortSignal.timeout(30000)
        });
      } catch { throw new AccountDeletionError("STORAGE_DELETE", "Storage deletion request failed."); }
      if (!response.ok) throw new AccountDeletionError("STORAGE_DELETE", "Storage deletion returned an unsuccessful response.");
    }
  }

  async function deleteOwnedRowsAndVerify(table, userId) {
    const allowedTables = new Set(["conversations", "projects", "kelma_feedback_submissions"]);
    if (!allowedTables.has(table)) throw new AccountDeletionError("DATA_DELETE", "Unsupported account data table.");

    const filter = "?user_id=eq." + encodeURIComponent(userId);
    let response;
    try {
      response = await fetchImpl(base + "/rest/v1/" + table + filter, {
        method: "DELETE", headers: authHeaders({ Prefer: "return=minimal" }), signal: AbortSignal.timeout(20000)
      });
    } catch { throw new AccountDeletionError("DATA_DELETE", "Account data cleanup request failed."); }
    if (!response.ok) throw new AccountDeletionError("DATA_DELETE", "Account data cleanup returned an unsuccessful response.");

    try {
      response = await fetchImpl(base + "/rest/v1/" + table + "?select=id&user_id=eq." +
        encodeURIComponent(userId) + "&limit=1", {
        method: "GET", headers: authHeaders(), signal: AbortSignal.timeout(15000)
      });
    } catch { throw new AccountDeletionError("DATA_VERIFY", "Account data cleanup could not be verified."); }
    if (!response.ok) throw new AccountDeletionError("DATA_VERIFY", "Account data verification returned an unsuccessful response.");

    let remaining;
    try { remaining = await response.json(); } catch {
      throw new AccountDeletionError("DATA_VERIFY", "Account data verification response was invalid.");
    }
    if (!Array.isArray(remaining) || remaining.length) {
      throw new AccountDeletionError("DATA_VERIFY", "Account-owned database rows remain after cleanup.");
    }
  }

  async function verifyAuthUserAbsent(userId) {
    let response;
    try {
      response = await fetchImpl(base + "/auth/v1/admin/users/" + encodeURIComponent(userId), {
        method: "GET", headers: authHeaders(), signal: AbortSignal.timeout(15000)
      });
    } catch { throw new AccountDeletionError("AUTH_VERIFY", "Auth deletion state could not be verified."); }
    if (response.status === 404) return true;
    if (response.ok) throw new AccountDeletionError("AUTH_VERIFY", "Auth user still exists after the deletion response.");
    throw new AccountDeletionError("AUTH_VERIFY", "Auth user absence could not be verified.");
  }

  async function deleteAuthUser(userId) {
    let response;
    try {
      response = await fetchImpl(base + "/auth/v1/admin/users/" + encodeURIComponent(userId), {
        method: "DELETE", headers: authHeaders(), signal: AbortSignal.timeout(15000)
      });
    } catch { throw new AccountDeletionError("AUTH_DELETE", "Auth deletion request failed; retry must verify the resulting Auth state."); }
    if (response.status === 404) {
      await verifyAuthUserAbsent(userId);
      return;
    }
    if (!response.ok) throw new AccountDeletionError("AUTH_DELETE", "Auth deletion returned an unsuccessful response.");
    // A successful HTTP response is not the final proof: confirm Auth no longer returns the user.
    await verifyAuthUserAbsent(userId);
  }

  async function cleanupStorage(userId) {
    const paths = await listOwnedStoragePaths(userId);
    await removeStoragePaths(paths);
    const remaining = await listOwnedStoragePaths(userId);
    if (remaining.length) throw new AccountDeletionError("STORAGE_VERIFY", "Storage still contains account-owned objects.");
    return { deletedStorageObjects: paths.length };
  }

  async function cleanupData(userId) {
    // Delete owner-scoped rows explicitly before Auth deletion; messages cascade from conversations.
    await deleteOwnedRowsAndVerify("conversations", userId);
    await deleteOwnedRowsAndVerify("projects", userId);
    // Feedback uses ON DELETE SET NULL, so remove its content rather than retaining an anonymized row.
    await deleteOwnedRowsAndVerify("kelma_feedback_submissions", userId);
  }

  async function deleteAccount(userId) {
    const storage = await cleanupStorage(userId);
    await cleanupData(userId);
    // Conversations, messages, projects, identities, and sessions cascade from auth.users.
    await deleteAuthUser(userId);
    return storage;
  }
  return { listOwnedStoragePaths, cleanupStorage, cleanupData, deleteAuthUser, verifyAuthUserAbsent, deleteAccount };
}
module.exports = { AccountDeletionError, readJwtAuthTime, isRecentAuthToken, isAccountDeletionConfirmationValid, createAccountDeletionService };
