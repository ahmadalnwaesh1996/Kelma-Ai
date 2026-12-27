"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const server = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
const app = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");

test("deletion start requires a signed-in user, recent authentication, and explicit confirmation", () => {
  const start = server.indexOf('app.post("/api/account/delete/start"');
  const end = server.indexOf('app.post("/api/account/delete/resume"', start);
  const route = server.slice(start, end);
  assert.match(route, /accountDeletionLimiter, requireAuthenticatedUser/);
  assert.match(route, /isRecentAuthToken\(authToken\)/);
  assert.match(route, /isAccountDeletionConfirmationValid\(req\.body, req\.authenticatedUser\.email\)/);
  assert.match(route, /Cache-Control", "no-store"/);
  assert.match(route, /journal\.begin\(req\.authenticatedUser\.id\)/);
  assert.match(route, /capability: operation\.capability/);
});

test("resume is capability-authorized without requiring an active Auth session", () => {
  const start = server.indexOf('app.post("/api/account/delete/resume"');
  const end = server.indexOf('app.post("/api/account/delete"', start);
  const route = server.slice(start, end);
  assert.doesNotMatch(route.split("\n")[0], /requireAuthenticatedUser/);
  assert.match(route, /x-account-deletion-capability/);
  assert.match(route, /workflow\.resume\(operationId, capability\)/);
  assert.match(route, /Cache-Control", "no-store"/);
  assert.match(server, /X-Account-Deletion-Capability/);
});

test("legacy one-shot route is disabled to prevent bypassing the durable journal", () => {
  const start = server.indexOf('app.post("/api/account/delete",');
  const end = server.indexOf("// Public support intake:", start);
  const route = server.slice(start, end);
  assert.match(route, /status\(410\)/);
  assert.doesNotMatch(route, /deleteAccount\(/);
});

test("account deletion UI starts, stores, resumes, and clears the pending capability", () => {
  assert.match(app, /\/api\/account\/delete\/start/);
  assert.match(app, /\/api\/account\/delete\/resume/);
  assert.match(app, /X-Account-Deletion-Capability/);
  assert.match(app, /sessionStorage\?\.setItem\(pendingKey/);
  assert.match(app, /sessionStorage\?\.removeItem\(pendingKey\)/);
  assert.match(app, /pendingDeletion\) await requestAccountDeletion\(null, null\)/);
});
