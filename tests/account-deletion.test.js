"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  readJwtAuthTime, isRecentAuthToken, isAccountDeletionConfirmationValid, createAccountDeletionService
} = require("../account-deletion");
const makeToken = payload => "header." + Buffer.from(JSON.stringify(payload)).toString("base64url") + ".signature";
const response = (status, body = []) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

test("requires a recent verified authentication timestamp", () => {
  const now = 2_000_000_000_000;
  const recent = makeToken({ auth_time: Math.floor((now - 5 * 60 * 1000) / 1000) });
  const stale = makeToken({ auth_time: Math.floor((now - 11 * 60 * 1000) / 1000) });
  const future = makeToken({ auth_time: Math.floor((now + 5 * 60 * 1000) / 1000) });
  assert.equal(readJwtAuthTime(recent), Math.floor((now - 5 * 60 * 1000) / 1000));
  assert.equal(isRecentAuthToken(recent, now), true);
  assert.equal(isRecentAuthToken(stale, now), false);
  assert.equal(isRecentAuthToken(future, now), false);
  assert.equal(isRecentAuthToken("not-a-jwt", now), false);
});
test("requires exact destructive confirmation and the signed-in email", () => {
  assert.equal(isAccountDeletionConfirmationValid({ confirmation: "DELETE", email: "User@Example.com" }, "user@example.com"), true);
  assert.equal(isAccountDeletionConfirmationValid({ confirmation: "delete", email: "user@example.com" }, "user@example.com"), false);
  assert.equal(isAccountDeletionConfirmationValid({ confirmation: "DELETE", email: "other@example.com" }, "user@example.com"), false);
});
test("recursively removes owned Storage objects before feedback and Auth records", async () => {
  const calls = [];
  let deleted = false;
  const userId = "123e4567-e89b-42d3-a456-426614174000";
  const fetchImpl = async (url, options = {}) => {
    const body = options.body ? JSON.parse(options.body) : null;
    calls.push({ url, method: options.method || "GET", body });
    if (url.includes("/storage/v1/object/list/")) {
      if (deleted) return response(200, []);
      return response(200, body.prefix === userId + "/"
        ? [{ name: "conversation-1", id: null, metadata: null }]
        : [{ name: "attachment.pdf", id: "object-id", metadata: { size: 12 } }]);
    }
    if (url.includes("/storage/v1/object/") && options.method === "DELETE") { deleted = true; return response(200, {}); }
    if (url.includes("/rest/v1/")) {
      return options.method === "GET" ? response(200, []) : response(204);
    }
    if (url.includes("/auth/v1/admin/users/")) return options.method === "DELETE" ? response(200, {}) : response(404, {});
    throw new Error("Unexpected request");
  };
  const service = createAccountDeletionService({ supabaseUrl: "https://example.supabase.co", serviceRoleKey: "server-only-secret", fetchImpl });
  const result = await service.deleteAccount(userId);
  assert.deepEqual(result, { deletedStorageObjects: 1 });
  assert.deepEqual(calls.map(call => call.method), [
    "POST", "POST", "DELETE", "POST",
    "DELETE", "GET", "DELETE", "GET", "DELETE", "GET", "DELETE", "GET"
  ]);
  assert.ok(calls.some(call => call.url.includes("/rest/v1/conversations?user_id=eq." + userId) && call.method === "DELETE"));
  assert.ok(calls.some(call => call.url.includes("/rest/v1/projects?user_id=eq." + userId) && call.method === "DELETE"));
  assert.ok(calls.some(call => call.url.includes("/rest/v1/kelma_feedback_submissions?user_id=eq." + userId) && call.method === "DELETE"));
  assert.ok(calls.at(-1).url.includes("/auth/v1/admin/users/" + userId));
});
test("bounds recursive traversal across excessive empty Storage folders", async () => {
  const userId = "123e4567-e89b-42d3-a456-426614174000";
  let listCalls = 0;
  const fetchImpl = async (url, options = {}) => {
    if (url.includes("/storage/v1/object/list/")) {
      listCalls++;
      const prefix = JSON.parse(options.body).prefix;
      if (prefix === userId + "/") {
        return response(200, Array.from({ length: 10000 }, (_, index) => ({
          name: "empty-folder-" + index, id: null, metadata: null
        })));
      }
      return response(200, []);
    }
    throw new Error("Unexpected request");
  };
  const service = createAccountDeletionService({
    supabaseUrl: "https://example.supabase.co",
    serviceRoleKey: "server-only-secret",
    fetchImpl
  });
  await assert.rejects(
    service.listOwnedStoragePaths(userId),
    error => error.stage === "STORAGE_LIMIT"
  );
  assert.equal(listCalls, 10000);
});

test("stops before feedback and Auth deletion when Storage removal fails", async () => {
  const calls = [];
  const userId = "123e4567-e89b-42d3-a456-426614174000";
  const fetchImpl = async (url, options = {}) => {
    calls.push(url);
    if (url.includes("/storage/v1/object/list/")) {
      const prefix = JSON.parse(options.body).prefix;
      return response(200, prefix === userId + "/"
        ? [{ name: "conversation-1", id: null, metadata: null }]
        : [{ name: "attachment.pdf", id: "object-id", metadata: { size: 12 } }]);
    }
    if (url.includes("/storage/v1/object/") && options.method === "DELETE") return response(500);
    throw new Error("Unexpected request");
  };
  const service = createAccountDeletionService({ supabaseUrl: "https://example.supabase.co", serviceRoleKey: "server-only-secret", fetchImpl });
  await assert.rejects(service.deleteAccount(userId), /Storage deletion returned/);
  assert.equal(calls.some(url => url.includes("/rest/v1/")), false);
  assert.equal(calls.some(url => url.includes("/auth/v1/admin/users/")), false);
});

test("does not delete Auth when owner-scoped database cleanup cannot be verified", async () => {
  const userId = "123e4567-e89b-42d3-a456-426614174000";
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url, method: options.method || "GET" });
    if (url.includes("/storage/v1/object/list/")) return response(200, []);
    if (url.includes("/rest/v1/conversations?user_id=") && options.method === "DELETE") return response(204);
    if (url.includes("/rest/v1/conversations?select=id")) return response(200, [{ id: "remaining-row" }]);
    throw new Error("Unexpected request");
  };
  const service = createAccountDeletionService({
    supabaseUrl: "https://example.supabase.co",
    serviceRoleKey: "server-only-secret",
    fetchImpl
  });
  await assert.rejects(service.deleteAccount(userId), error => error.stage === "DATA_VERIFY");
  assert.equal(calls.some(call => call.url.includes("/auth/v1/admin/users/")), false);
});

test("a repeated Auth deletion verifies user absence after a 404", async () => {
  const userId = "123e4567-e89b-42d3-a456-426614174000";
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({url,method:options.method || "GET"});
    if (url.includes("/auth/v1/admin/users/")) {
      return options.method === "DELETE" ? response(404) : response(404);
    }
    throw new Error("Unexpected request");
  };
  const service = createAccountDeletionService({supabaseUrl:"https://example.supabase.co",serviceRoleKey:"server-only-secret",fetchImpl});
  await service.deleteAuthUser(userId);
  assert.deepEqual(calls.map(x=>x.method),["DELETE","GET"]);
});

test("a successful Auth deletion response is verified by a follow-up absence check", async () => {
  const userId = "123e4567-e89b-42d3-a456-426614174000";
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push(options.method || "GET");
    if (url.includes("/auth/v1/admin/users/")) {
      return options.method === "DELETE" ? response(200, { id: userId }) : response(404);
    }
    throw new Error("Unexpected request");
  };
  const service = createAccountDeletionService({supabaseUrl:"https://example.supabase.co",serviceRoleKey:"server-only-secret",fetchImpl});
  await service.deleteAuthUser(userId);
  assert.deepEqual(calls, ["DELETE", "GET"]);
});

test("a successful Auth deletion response is not accepted while the user still exists", async () => {
  const userId = "123e4567-e89b-42d3-a456-426614174000";
  const fetchImpl = async (url, options = {}) => {
    if (url.includes("/auth/v1/admin/users/")) {
      return options.method === "DELETE" ? response(200, { id: userId }) : response(200, { id: userId });
    }
    throw new Error("Unexpected request");
  };
  const service = createAccountDeletionService({supabaseUrl:"https://example.supabase.co",serviceRoleKey:"server-only-secret",fetchImpl});
  await assert.rejects(service.deleteAuthUser(userId), error => error.stage === "AUTH_VERIFY");
});

test("a 404 deletion response is not accepted while the Auth user still exists", async () => {
  const userId = "123e4567-e89b-42d3-a456-426614174000";
  const fetchImpl = async (url, options = {}) => {
    if (url.includes("/auth/v1/admin/users/")) {
      return options.method === "DELETE" ? response(404) : response(200,{id:userId});
    }
    throw new Error("Unexpected request");
  };
  const service = createAccountDeletionService({supabaseUrl:"https://example.supabase.co",serviceRoleKey:"server-only-secret",fetchImpl});
  await assert.rejects(service.deleteAuthUser(userId), error => error.stage === "AUTH_VERIFY");
});

test("Auth state verification failures do not report successful deletion", async () => {
  const userId = "123e4567-e89b-42d3-a456-426614174000";
  const fetchImpl = async (url, options = {}) => {
    if (url.includes("/auth/v1/admin/users/")) {
      if (options.method === "DELETE") return response(404);
      throw new Error("network unavailable");
    }
    throw new Error("Unexpected request");
  };
  const service = createAccountDeletionService({supabaseUrl:"https://example.supabase.co",serviceRoleKey:"server-only-secret",fetchImpl});
  await assert.rejects(service.deleteAuthUser(userId), error => error.stage === "AUTH_VERIFY");
});

test("detects an object registered after the initial Storage listing and blocks data/Auth cleanup", async () => {
  const userId = "123e4567-e89b-42d3-a456-426614174000";
  let listingPass = 0;
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url, method: options.method || "GET" });
    if (url.includes("/storage/v1/object/list/")) {
      listingPass++;
      // The first full traversal sees no registered object. A delayed upload
      // commits its Storage metadata before the verification traversal.
      if (listingPass === 1) return response(200, []);
      return response(200, [{ name: "late-upload.pdf", id: "late-object", metadata: { size: 64 } }]);
    }
    throw new Error("Unexpected request");
  };
  const service = createAccountDeletionService({
    supabaseUrl: "https://example.supabase.co",
    serviceRoleKey: "server-only-secret",
    fetchImpl
  });

  await assert.rejects(
    service.deleteAccount(userId),
    error => error.stage === "STORAGE_VERIFY"
  );
  assert.equal(listingPass, 2);
  assert.equal(calls.some(call => call.url.includes("/rest/v1/")), false);
  assert.equal(calls.some(call => call.url.includes("/auth/v1/admin/users/")), false);
});
