import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { buildPreviewAssets } from "../scripts/build-preview-assets.mjs";

test("preview build contains public assets and the guarded Pages Worker entry", async () => {
  const tempRoot = await mkdtemp(resolve(process.cwd(), ".preview-build-test-"));
  const output = join(tempRoot, "dist");
  try {
    const result = await buildPreviewAssets(output);
    const wrangler = JSON.parse(await readFile(resolve(process.cwd(), "wrangler.json"), "utf8"));

    assert.equal(wrangler.main, "worker.mjs");
    assert.equal(wrangler.assets.directory, "./dist");
    assert.equal(result.output, output);
    assert.deepEqual(result.copiedFiles, [
      "index.html",
      "_redirects",
      "style.css",
      "kelma-emerald-ui.css",
      "app.js",
      "manifest.webmanifest",
      "favicon.svg",
      "brain.svg",
      "welcome-brain.svg",
      "privacy.html",
      "terms.html",
      "attachment-url-guard.js",
      "attachment-cleanup-guard.js",
      "attachment-cleanup-policy.js",
      "attachment-cleanup-runner.js",
      "attachment-reference-pager.js",
      "attachment-extraction-response.js",
      "attachment-upload-recovery.js",
      "pull-to-refresh.js",
      "guest-conversation-import.js",
      "account-local-cleanup.js",
      "conversation-memory.js",
      "smart-tutor-ui.js",
      "powerpoint-ui.js",
      "image-studio.js",
      "video-analysis-ui.js",
      "trading/paper-portfolio.js",
      "trading/trading-center.js",
      "trading/trading-center.css"
    ]);
    assert.notEqual(await readFile(join(output, "index.html"), "utf8"), "");
    assert.equal(
      await readFile(join(output, "_worker.js"), "utf8"),
      await readFile(resolve(process.cwd(), "worker.mjs"), "utf8")
    );
    assert.equal(await readFile(join(output, ".assetsignore"), "utf8"), "");
    await assert.rejects(readFile(join(output, "_routes.json")), { code: "ENOENT" });
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }
});
