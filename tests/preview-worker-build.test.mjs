import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { buildPreviewAssets } from "../scripts/build-preview-assets.mjs";

test("preview build includes the Pages Worker and API-only route manifest", async () => {
  const tempRoot = await mkdtemp(resolve(process.cwd(), ".preview-build-test-"));
  const output = join(tempRoot, "dist");
  try {
    const result = await buildPreviewAssets(output);
    const worker = await readFile(join(output, "_worker.js"), "utf8");
    const sourceWorker = await readFile(resolve(process.cwd(), "worker.mjs"), "utf8");
    const routes = JSON.parse(await readFile(join(output, "_routes.json"), "utf8"));
    const assetsIgnore = await readFile(join(output, ".assetsignore"), "utf8");

    assert.equal(worker, sourceWorker);
    assert.deepEqual(routes, { version: 1, include: ["/api/*"], exclude: [] });
    assert.equal(assetsIgnore, "");
    assert.equal(result.workerEntry, "_worker.js");
    assert.equal(result.routesFile, "_routes.json");
    assert.equal(await readFile(join(output, "index.html"), "utf8") !== "", true);
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }
});
