const test = require("node:test");
const assert = require("node:assert/strict");
const { validateGitHubRepairToken } = require("../github-repair-token");

function response(status, data = {}) {
  return { ok: status >= 200 && status < 300, status, json: async () => data };
}

test("rejects missing or newline-containing tokens without making a request", async () => {
  let calls = 0;
  const fetchImpl = async () => { calls += 1; return response(200); };
  assert.equal((await validateGitHubRepairToken({ token: "", fetchImpl })).code, "TOKEN_MISSING");
  assert.equal((await validateGitHubRepairToken({ token: "abc\ndef", fetchImpl })).code, "TOKEN_MISSING");
  assert.equal(calls, 0);
});

test("checks repository push access and the test branch SHA", async () => {
  const calls = [];
  const sha = "a".repeat(40);
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith("/branches/auth-integration")) return response(200, { commit: { sha } });
    return response(200, { permissions: { push: true } });
  };
  const result = await validateGitHubRepairToken({ token: "ghp_example", fetchImpl });
  assert.equal(result.ok, true);
  assert.equal(result.branch, "auth-integration");
  assert.equal(result.commitSha, sha);
  assert.equal(result.repositoryAccess, true);
  assert.equal(result.tokenWritePermissionVerified, false);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].options.headers.Authorization, "Bearer ghp_example");
});

test("does not expose token or upstream response body on invalid credentials", async () => {
  const secret = "ghp_do_not_leak";
  const result = await validateGitHubRepairToken({
    token: secret,
    fetchImpl: async () => response(401, { message: "bad credentials", echoed: secret })
  });
  assert.equal(result.ok, false);
  assert.equal(result.code, "TOKEN_INVALID");
  assert.equal(JSON.stringify(result).includes(secret), false);
  assert.equal(JSON.stringify(result).includes("bad credentials"), false);
});

test("validates repository access without claiming token write permission", async () => {
  const sha = "b".repeat(40);
  let call = 0;
  const result = await validateGitHubRepairToken({
    token: "ghp_example",
    fetchImpl: async () => (++call === 1
      ? response(200, { permissions: { pull: true, push: false } })
      : response(200, { commit: { sha } }))
  });
  assert.equal(result.ok, true);
  assert.equal(result.repositoryAccess, true);
  assert.equal(result.repositoryRoleAllowsPush, false);
  assert.equal(result.tokenWritePermissionVerified, false);
});

test("handles GitHub network failures without leaking request details", async () => {
  const result = await validateGitHubRepairToken({
    token: "ghp_example",
    fetchImpl: async () => { throw new Error("secret request detail"); }
  });
  assert.equal(result.code, "GITHUB_UNREACHABLE");
  assert.equal(JSON.stringify(result).includes("secret request detail"), false);
});
