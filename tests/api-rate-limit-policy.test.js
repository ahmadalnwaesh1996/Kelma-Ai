const test = require("node:test");
const assert = require("node:assert/strict");
const { shouldSkipGeneralApiRateLimit } = require("../api-rate-limit-policy");

test("authenticated ordinary chat bypasses the general API limiter", () => {
  assert.equal(shouldSkipGeneralApiRateLimit({ authenticatedUser: { id: "user-1" }, method: "POST", path: "/chat" }), true);
});

test("authenticated streaming chat bypasses the general API limiter", () => {
  assert.equal(shouldSkipGeneralApiRateLimit({ authenticatedUser: { id: "user-1" }, method: "POST", path: "/chat/stream" }), true);
});

test("guest chat remains subject to the general API limiter", () => {
  assert.equal(shouldSkipGeneralApiRateLimit({ method: "POST", path: "/chat/stream" }), false);
});

test("other authenticated API endpoints remain rate limited", () => {
  assert.equal(shouldSkipGeneralApiRateLimit({ authenticatedUser: { id: "user-1" }, method: "POST", path: "/search" }), false);
});

test("search progress polling retains its dedicated limiter", () => {
  assert.equal(shouldSkipGeneralApiRateLimit({ method: "GET", path: "/search/progress/abc12345" }), true);
});
