"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { assertCurrentUser } = require("../attachment-cleanup-guard");

test("cleanup is allowed only while the original account remains active", () => {
  let activeUserId = "user-a";
  assert.equal(assertCurrentUser("user-a", () => activeUserId), true);

  activeUserId = "user-b";
  assert.throws(
    () => assertCurrentUser("user-a", () => activeUserId),
    /active account changed/
  );
});

test("cleanup rejects missing account identity or getter", () => {
  assert.throws(() => assertCurrentUser("", () => "user-a"), /active account changed/);
  assert.throws(() => assertCurrentUser("user-a", null), /active account changed/);
});
