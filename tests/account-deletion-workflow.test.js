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
test("data cleanup failure remains resumable at data_cleanup", async () => {
  const h = harness("data_cleanup", "data");
  await assert.rejects(h.workflow.resume(operationId, capability), /data failed/);
  assert.equal(h.getStage(), "data_cleanup");
  assert.equal(h.calls.includes("storage"), false);
  assert.equal(h.calls.includes("auth"), false);
  assert.ok(h.calls.includes("failure:data_cleanup:FEEDBACK_DELETE"));
});

test("Auth deletion failure remains resumable at auth_deletion", async () => {
  const h = harness("auth_deletion", "auth");
  await assert.rejects(h.workflow.resume(operationId, capability), /auth failed/);
  assert.equal(h.getStage(), "auth_deletion");
  assert.equal(h.calls.includes("storage"), false);
  assert.equal(h.calls.includes("data"), false);
  assert.ok(h.calls.includes("failure:auth_deletion:AUTH_DELETE"));
});

test("capability rotation invalidates an in-flight worker and permits a fresh resume", async () => {
  const oldCapability = "H".repeat(43);
  const newCapability = "J".repeat(43);
  let activeCapability = oldCapability;
  let stage = "storage_cleanup";
  let storageCalls = 0;
  let releaseFirstStorage;
  const firstStorageGate = new Promise(resolve => { releaseFirstStorage = resolve; });
  const journal = {
    async getWorker(id, token) {
      if (token !== activeCapability) throw new Error("invalid capability");
      return { operation_id: id, user_id: userId, stage };
    },
    async advance(id, token, expected, next) {
      if (token !== activeCapability || stage !== expected) return false;
      stage = next;
      return true;
    },
    async recordFailure(id, token, expected) {
      return token === activeCapability && stage === expected && stage !== "completed";
    }
  };
  const deletionService = {
    async cleanupStorage(id) {
      assert.equal(id, userId);
      storageCalls++;
      if (storageCalls === 1) await firstStorageGate;
      return { deletedStorageObjects: 1 };
    },
    async cleanupData() {},
    async deleteAuthUser() {}
  };
  const workflow = createAccountDeletionWorkflow({ journal, deletionService });
  const staleWorker = workflow.resume(operationId, oldCapability);
  while (storageCalls === 0) await new Promise(resolve => setImmediate(resolve));

  // Simulate a second begin() rotating the durable capability hash.
  activeCapability = newCapability;
  releaseFirstStorage();
  await assert.rejects(staleWorker, /transition was not confirmed/);
  assert.equal(stage, "storage_cleanup");

  const resumed = await workflow.resume(operationId, newCapability);
  assert.equal(resumed.completed, true);
  assert.equal(stage, "completed");
  assert.equal(storageCalls, 2);
});
test("retries the same stage when the advance request fails before the journal commits", async () => {
  let stage = "storage_cleanup";
  let storageCalls = 0;
  let failFirstAdvance = true;
  const journal = {
    async getWorker() {
      return { operation_id: operationId, user_id: userId, stage };
    },
    async advance(id, token, expected, next) {
      if (failFirstAdvance && expected === "storage_cleanup") {
        failFirstAdvance = false;
        throw new Error("journal network timeout before commit");
      }
      if (stage !== expected) return false;
      stage = next;
      return true;
    },
    async recordFailure(id, token, expected) {
      return stage === expected;
    }
  };
  const deletionService = {
    async cleanupStorage() { storageCalls++; return { deletedStorageObjects: 1 }; },
    async cleanupData() {},
    async deleteAuthUser() {}
  };
  const workflow = createAccountDeletionWorkflow({ journal, deletionService });
  await assert.rejects(workflow.resume(operationId, capability), /journal network timeout/);
  assert.equal(stage, "storage_cleanup");
  const result = await workflow.resume(operationId, capability);
  assert.equal(result.completed, true);
  assert.equal(storageCalls, 2);
  assert.equal(stage, "completed");
});

test("does not repeat a stage when its journal transition committed but the response was lost", async () => {
  let stage = "storage_cleanup";
  let storageCalls = 0;
  let loseFirstResponse = true;
  const journal = {
    async getWorker() {
      return { operation_id: operationId, user_id: userId, stage };
    },
    async advance(id, token, expected, next) {
      if (stage !== expected) return false;
      stage = next;
      if (loseFirstResponse && expected === "storage_cleanup") {
        loseFirstResponse = false;
        throw new Error("journal response lost after commit");
      }
      return true;
    },
    async recordFailure(id, token, expected) {
      // The durable stage already changed, so a stale failure must not apply.
      return stage === expected;
    }
  };
  const deletionService = {
    async cleanupStorage() { storageCalls++; return { deletedStorageObjects: 1 }; },
    async cleanupData() {},
    async deleteAuthUser() {}
  };
  const workflow = createAccountDeletionWorkflow({ journal, deletionService });
  await assert.rejects(workflow.resume(operationId, capability), /journal response lost/);
  assert.equal(stage, "data_cleanup");
  const result = await workflow.resume(operationId, capability);
  assert.equal(result.completed, true);
  assert.equal(storageCalls, 1);
  assert.equal(stage, "completed");
});

