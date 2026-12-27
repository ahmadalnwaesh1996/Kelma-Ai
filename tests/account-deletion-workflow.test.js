"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createAccountDeletionWorkflow } = require("../account-deletion-workflow");

const operationId = "223e4567-e89b-42d3-a456-426614174000";
const userId = "123e4567-e89b-42d3-a456-426614174000";
const capability = "F".repeat(43);

function harness(initialStage = "requested", failAt = null) {
  let stage = initialStage;
  const calls = [];
  const journal = {
    async getWorker(id, token) {
      assert.equal(id, operationId);
      assert.equal(token, capability);
      calls.push("get:" + stage);
      return { operation_id: id, user_id: userId, stage };
    },
    async advance(id, token, expected, next) {
      calls.push("advance:" + expected + ">" + next);
      if (stage !== expected) return false;
      stage = next;
      return true;
    },
    async recordFailure(id, token, expectedStage, errorStage) {
      calls.push("failure:" + expectedStage + ":" + errorStage);
      return true;
    }
  };
  const deletionService = {
    async cleanupStorage(id) {
      calls.push("storage");
      assert.equal(id, userId);
      if (failAt === "storage") { const e = new Error("storage failed"); e.stage = "STORAGE_DELETE"; throw e; }
      return { deletedStorageObjects: 3 };
    },
    async cleanupData(id) {
      calls.push("data");
      assert.equal(id, userId);
      if (failAt === "data") { const e = new Error("data failed"); e.stage = "FEEDBACK_DELETE"; throw e; }
    },
    async deleteAuthUser(id) {
      calls.push("auth");
      assert.equal(id, userId);
      if (failAt === "auth") { const e = new Error("auth failed"); e.stage = "AUTH_DELETE"; throw e; }
    }
  };
  return { workflow: createAccountDeletionWorkflow({ journal, deletionService }), calls, getStage: () => stage };
}

test("resume processes each deletion stage in order and marks completion last", async () => {
  const h = harness();
  const result = await h.workflow.resume(operationId, capability);
  assert.equal(result.completed, true);
  assert.equal(result.stage, "completed");
  assert.equal(h.getStage(), "completed");
  assert.deepEqual(h.calls.filter(x => ["storage", "data", "auth"].includes(x)), ["storage", "data", "auth"]);
  assert.ok(h.calls.indexOf("storage") < h.calls.indexOf("data"));
  assert.ok(h.calls.indexOf("data") < h.calls.indexOf("auth"));
  assert.equal(h.calls.at(-1), "get:completed");
});

test("resume continues from the persisted stage without repeating earlier stages", async () => {
  const h = harness("data_cleanup");
  const result = await h.workflow.resume(operationId, capability);
  assert.equal(result.completed, true);
  assert.equal(h.calls.includes("storage"), false);
  assert.deepEqual(h.calls.filter(x => ["data", "auth"].includes(x)), ["data", "auth"]);
});

test("a failed stage is recorded and later stages are not attempted", async () => {
  const h = harness("storage_cleanup", "storage");
  await assert.rejects(h.workflow.resume(operationId, capability), /storage failed/);
  assert.equal(h.calls.includes("data"), false);
  assert.equal(h.calls.includes("auth"), false);
  assert.ok(h.calls.includes("failure:storage_cleanup:STORAGE_DELETE"));
});

test("completed operations are idempotent and do not rerun destructive actions", async () => {
  const h = harness("completed");
  const result = await h.workflow.resume(operationId, capability);
  assert.equal(result.completed, true);
  assert.deepEqual(h.calls, ["get:completed"]);
});

test("workflow stops if the durable journal refuses a stage transition", async () => {
  const calls = [];
  const journal = {
    async getWorker() {
      calls.push("get");
      return { operation_id: operationId, user_id: userId, stage: "requested" };
    },
    async advance() { calls.push("advance"); return false; },
    async recordFailure(id, token, expectedStage) { calls.push("failure:" + expectedStage); return true; }
  };
  const deletionService = {
    async cleanupStorage() { calls.push("storage"); return { deletedStorageObjects: 1 }; },
    async cleanupData() { calls.push("data"); },
    async deleteAuthUser() { calls.push("auth"); }
  };
  const workflow = createAccountDeletionWorkflow({ journal, deletionService });
  await assert.rejects(workflow.resume(operationId, capability), /transition was not confirmed/);
  assert.deepEqual(calls, ["get", "advance", "failure:requested"]);
});

test("stale failure records are rejected after a concurrent stage advance", async () => {
  let stage = "data_cleanup";
  const journal = {
    async getWorker() { return { operation_id: operationId, user_id: userId, stage: "storage_cleanup" }; },
    async advance() { return false; },
    async recordFailure(id, token, expectedStage) { return stage === expectedStage && stage !== "completed"; }
  };
  const deletionService = { async cleanupStorage() { return { deletedStorageObjects: 1 }; }, async cleanupData() {}, async deleteAuthUser() {} };
  const workflow = createAccountDeletionWorkflow({ journal, deletionService });
  await assert.rejects(workflow.resume(operationId, capability), /transition was not confirmed/);
  assert.equal(stage, "data_cleanup");
});

test("concurrent resumes may repeat idempotent storage cleanup but only one worker advances", async () => {
  let stage = "storage_cleanup";
  let storageCalls = 0;
  let dataCalls = 0;
  let authCalls = 0;
  let releaseStorage;
  const storageGate = new Promise(resolve => { releaseStorage = resolve; });
  const journal = {
    async getWorker(id, token) {
      assert.equal(id, operationId);
      assert.equal(token, capability);
      return { operation_id: id, user_id: userId, stage };
    },
    async advance(id, token, expected, next) {
      if (stage !== expected) return false;
      stage = next;
      return true;
    },
    async recordFailure(id, token, expected) {
      // A stale worker must not overwrite the stage advanced by its peer.
      return stage === expected && stage !== "completed";
    }
  };
  const deletionService = {
    async cleanupStorage(id) {
      assert.equal(id, userId);
      storageCalls++;
      if (storageCalls === 2) releaseStorage();
      await storageGate;
      return { deletedStorageObjects: 2 };
    },
    async cleanupData(id) { assert.equal(id, userId); dataCalls++; },
    async deleteAuthUser(id) { assert.equal(id, userId); authCalls++; }
  };
  const workflow = createAccountDeletionWorkflow({ journal, deletionService });
  const results = await Promise.allSettled([
    workflow.resume(operationId, capability),
    workflow.resume(operationId, capability)
  ]);
  assert.equal(storageCalls, 2);
  assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
  assert.equal(results.filter(result => result.status === "rejected").length, 1);
  assert.equal(dataCalls, 1);
  assert.equal(authCalls, 1);
  assert.equal(stage, "completed");
});

