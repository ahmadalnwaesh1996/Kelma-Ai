import test from "node:test";
import assert from "node:assert/strict";
import { access, mkdtemp, readFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { buildPreviewAssets, PREVIEW_PUBLIC_FILES } from "../scripts/build-preview-assets.mjs";

const root = resolve(new URL("..", import.meta.url).pathname);
test("preview asset build copies only the explicit public allowlist", async () => {
  const output = join(root, ".tmp-preview-assets-test");
  try {
    const result = await buildPreviewAssets(output);
    assert.equal(result.copiedFiles.length, PREVIEW_PUBLIC_FILES.length);
    for (const file of PREVIEW_PUBLIC_FILES) await access(join(output, file));
    await assert.rejects(access(join(output, "runner-lab", "README.md")));
    await assert.rejects(access(join(output, "runner-site", "SECURITY_DESIGN.md")));
    await assert.rejects(access(join(output, "docs", "AI_CAPABILITIES_EXPANSION_PLAN.md")));
    const html = await readFile(join(output, "index.html"), "utf8");
    for (const file of ["app.js", "style.css", "smart-tutor-ui.js", "powerpoint-ui.js", "image-studio.js", "video-analysis-ui.js"]) {
      assert.match(html, new RegExp(file.replace(/[.*+?^${}()|[\\]\\]/g, "\\$&")));
    }
  } finally {
    await rm(output, { recursive: true, force: true });
  }
});
