const test = require("node:test");
const assert = require("node:assert/strict");
const { runGitHubRepairWriteCheck } = require("../github-repair-write-check");

const sha = "a".repeat(40);
function response(status, data = null) {
  return { ok: status >= 200 && status < 300, status, json: async () => data };
}

test("creates, verifies, and removes an isolated temporary branch", async () => {
  const calls = [];
  const id = "b".repeat(32);
  const marker = "Kelma AI GitHub write permission check " + id;
  const fetchImpl = async (url, options) => {
    calls.push({ url, method: options.method, body: options.body });
    if (url.endsWith("/branches/auth-integration")) return response(200, { commit: { sha } });
    if (url.endsWith("/git/refs") && options.method === "POST") return response(201, {});
    if (url.includes("/contents/.kelma-ai-repair-check/") && options.method === "PUT") return response(201, {});
    if (url.includes("/contents/.kelma-ai-repair-check/") && options.method === "GET") {
      return response(200, { content: Buffer.from(marker).toString("base64") });
    }
    if (url.includes("/git/refs/heads/") && options.method === "DELETE") return response(204);
    throw new Error("Unexpected request");
  };
  const result = await runGitHubRepairWriteCheck({ token: "ghp_example", id, fetchImpl });
  assert.equal(result.ok, true);
  assert.equal(result.writePermissionVerified, true);
  assert.equal(result.cleanupSucceeded, true);
  assert.equal(calls.length, 5);
  assert.equal(calls[1].body.includes("auth-integration"), false);
  assert.equal(calls[4].method, "DELETE");
});

test("does not claim write permission when GitHub denies temporary branch creation", async () => {
  let calls = 0;
  const result = await runGitHubRepairWriteCheck({
    token: "ghp_example",
    id: "c".repeat(32),
    fetchImpl: async () => (++calls === 1
      ? response(200, { commit: { sha } })
      : response(403, { message: "forbidden" }))
  });
  assert.equal(result.ok, false);
  assert.equal(result.code, "BRANCH_CREATE_PERMISSION_DENIED");
  assert.equal(result.stage, "create_branch");
  assert.equal(result.httpStatus, 403);
  assert.equal(result.writePermissionVerified, undefined);
  assert.equal(calls, 2);
});

test("rejects invalid IDs and missing tokens before network access", async () => {
  let calls = 0;
  const fetchImpl = async () => { calls += 1; return response(200); };
  assert.equal((await runGitHubRepairWriteCheck({ token: "", id: "d".repeat(32), fetchImpl })).code, "TOKEN_MISSING");
  assert.equal((await runGitHubRepairWriteCheck({ token: "ghp_example", id: "bad", fetchImpl })).code, "INVALID_CHECK_ID");
  assert.equal(calls, 0);
});

test("reports cleanup failure without hiding that the write itself succeeded", async () => {
  const id = "e".repeat(32);
  const marker = "Kelma AI GitHub write permission check " + id;
  const fetchImpl = async (url, options) => {
    if (url.endsWith("/branches/auth-integration")) return response(200, { commit: { sha } });
    if (url.endsWith("/git/refs") && options.method === "POST") return response(201, {});
    if (url.includes("/contents/.kelma-ai-repair-check/") && options.method === "PUT") return response(201, {});
    if (url.includes("/contents/.kelma-ai-repair-check/") && options.method === "GET") return response(200, { content: Buffer.from(marker).toString("base64") });
    if (url.includes("/git/refs/heads/") && options.method === "DELETE") return response(500);
    throw new Error("Unexpected request");
  };
  const result = await runGitHubRepairWriteCheck({ token: "ghp_example", id, fetchImpl });
  assert.equal(result.ok, true);
  assert.equal(result.writePermissionVerified, true);
  assert.equal(result.cleanupSucceeded, false);
  assert.ok(result.temporaryBranch.startsWith("kelma-ai-repair-check-"));
});
