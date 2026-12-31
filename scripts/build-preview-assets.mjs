import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export const PREVIEW_PUBLIC_FILES = Object.freeze([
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

export async function buildPreviewAssets(outputDirectory = resolve(ROOT, "dist")) {
  const output = resolve(outputDirectory);
  const relativeOutput = relative(ROOT, output);
  if (!relativeOutput || relativeOutput === ".." ||
      relativeOutput.startsWith(".." + sep) || isAbsolute(relativeOutput)) {
    throw new Error("Preview output directory must be a child of the repository root.");
  }

  await rm(output, { recursive: true, force: true });
  await mkdir(output, { recursive: true });

  for (const file of PREVIEW_PUBLIC_FILES) {
    const destination = resolve(output, file);
    await mkdir(dirname(destination), { recursive: true });
    await cp(resolve(ROOT, file), destination);
  }

  // Cloudflare Pages advanced mode loads _worker.js from the output root.
  // Keep the same guarded API proxy on the Pages preview hostname as on Workers.
  await cp(resolve(ROOT, "worker.mjs"), resolve(output, "_worker.js"));
  // Explicitly mark the Pages advanced-mode Worker as intentional. Without an
  // empty .assetsignore in the asset root, Wrangler treats _worker.js as a
  // public asset and refuses to deploy it.
  await writeFile(resolve(output, ".assetsignore"), "", "utf8");

  return {
    output,
    copiedFiles: [...PREVIEW_PUBLIC_FILES],
    workerEntry: "_worker.js"
  };
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : "";
if (invokedPath === fileURLToPath(import.meta.url)) {
  const result = await buildPreviewAssets();
  process.stdout.write(`Prepared ${result.copiedFiles.length} public files in ${result.output}\\n`);
}
