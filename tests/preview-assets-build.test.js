import test from "node:test";
import assert from "node:assert/strict";
import { access, readFile, rm } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildPreviewAssets, PREVIEW_PUBLIC_FILES } from "../scripts/build-preview-assets.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
test("preview asset build copies only the explicit public allowlist", async () => {
  const output = join(root, ".tmp-preview-assets-test");
  try {
    const result = await buildPreviewAssets(output);
    assert.equal(result.copiedFiles.length, PREVIEW_PUBLIC_FILES.length);
    assert.equal(result.workerEntry, "_worker.js");
    assert.equal(await readFile(join(output, "_worker.js"), "utf8"), await readFile(join(root, "worker.mjs"), "utf8"));
    for (const file of PREVIEW_PUBLIC_FILES) await access(join(output, file));
    await assert.rejects(access(join(output, "runner-lab", "README.md")));
    await assert.rejects(access(join(output, "runner-site", "SECURITY_DESIGN.md")));
    await assert.rejects(access(join(output, "docs", "AI_CAPABILITIES_EXPANSION_PLAN.md")));
    const html = await readFile(join(output, "index.html"), "utf8");
    for (const file of ["app.js", "style.css", "smart-tutor-ui.js", "powerpoint-ui.js", "image-studio.js", "video-analysis-ui.js"]) {
      assert.ok(html.includes(file), `index.html must load ${file}`);
    }
  } finally {
    await rm(output, { recursive: true, force: true });
  }
});
