"use strict";

const { STAGES } = require("./account-deletion-journal");

function createAccountDeletionWorkflow({ journal, deletionService }) {
  if (!journal || !deletionService ||
      typeof journal.getWorker !== "function" ||
      typeof journal.advance !== "function" ||
      typeof journal.recordFailure !== "function" ||
      typeof deletionService.cleanupStorage !== "function" ||
      typeof deletionService.cleanupData !== "function" ||
      typeof deletionService.deleteAuthUser !== "function") {
    throw new TypeError("Account deletion workflow dependencies are incomplete.");
  }

  async function resume(operationId, capability) {
    let deletedStorageObjects = null;
    let activeStage = null;
    try {
      for (let step = 0; step < STAGES.length + 1; step++) {
        const operation = await journal.getWorker(operationId, capability);
        const stage = operation.stage;
        activeStage = stage;
        const userId = operation.user_id;

        if (stage === "completed") {
          return { completed: true, stage, deletedStorageObjects };
        }

        if (stage === "requested") {
          if (await journal.advance(operationId, capability, "requested", "storage_cleanup") !== true) {
            throw new Error("Deletion stage transition was not confirmed.");
          }
          continue;
        }

        if (stage === "storage_cleanup") {
          const result = await deletionService.cleanupStorage(userId);
          deletedStorageObjects = result.deletedStorageObjects;
          if (await journal.advance(operationId, capability, "storage_cleanup", "data_cleanup") !== true) {
            throw new Error("Deletion stage transition was not confirmed.");
          }
          continue;
        }

        if (stage === "data_cleanup") {
          await deletionService.cleanupData(userId);
          if (await journal.advance(operationId, capability, "data_cleanup", "auth_deletion") !== true) {
            throw new Error("Deletion stage transition was not confirmed.");
          }
          continue;
        }

        if (stage === "auth_deletion") {
          await deletionService.deleteAuthUser(userId);
          if (await journal.advance(operationId, capability, "auth_deletion", "completed") !== true) {
            throw new Error("Deletion stage transition was not confirmed.");
          }
          continue;
        }

        throw new Error("Unsupported account deletion stage.");
      }
      throw new Error("Account deletion did not reach a terminal stage.");
    } catch (error) {
      try {
        if (activeStage && activeStage !== "completed") {
          await journal.recordFailure(operationId, capability, activeStage, error?.stage || error?.name || "UNKNOWN");
        }
      } catch {
        // Preserve the original failure; the capability holder can retry later.
      }
      throw error;
    }
  }

  return { resume };
}

module.exports = { createAccountDeletionWorkflow };
