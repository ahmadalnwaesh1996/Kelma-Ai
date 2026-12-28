import { readFile, rm, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const target = process.argv[2];
if (!['parent', 'runner'].includes(target)) throw new Error('Usage: node runner-lab/deploy/build.mjs <parent|runner>');

function requireOrigin(name) {
  const raw = process.env[name];
  if (!raw) throw new Error(name + ' is required (for example: https://your-project.pages.dev)');
  const url = new URL(raw);
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' ||
      url.search || url.hash || url.origin !== raw.replace(/\/$/u, '')) {
    throw new Error(name + ' must be a bare HTTPS origin with no path, query, or credentials');
  }
  if (['localhost', '127.0.0.1', '::1'].includes(url.hostname)) throw new Error(name + ' must not point to localhost');
  return url.origin;
}

const parentOrigin = requireOrigin('PARENT_ORIGIN');
const runnerOrigin = requireOrigin('RUNNER_ORIGIN');
if (parentOrigin === runnerOrigin) throw new Error('PARENT_ORIGIN and RUNNER_ORIGIN must be different origins');

const defaultOut = join(ROOT, 'deploy', target === 'parent' ? 'dist-parent' : 'dist-runner');
const outDir = resolve(process.env.OUT_DIR || defaultOut);
const deployRoot = resolve(ROOT, 'deploy');
if (!outDir.startsWith(deployRoot + sep)) throw new Error('OUT_DIR must be inside runner-lab/deploy to prevent deleting unrelated files');

const files = target === 'parent'
  ? [['parent.html', 'index.html'], ['parent.js', 'parent.js'], ['protocol-state.mjs', 'protocol-state.mjs'], ['frame-session.mjs', 'frame-session.mjs'], ['navigation-target.html', 'navigation-target.html']]
  : [['runner.html', 'index.html'], ['runner.js', 'runner.js'], ['worker-probe.js', 'worker-probe.js'], ['worker-watchdog.mjs', 'worker-watchdog.mjs'], ['lifecycle-protocol.mjs', 'lifecycle-protocol.mjs'], ['lifecycle-worker.js', 'lifecycle-worker.js']];

await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });
for (const pair of files) {
  const source = pair[0], destination = pair[1];
  let content = await readFile(join(ROOT, source), 'utf8');
  if (source === 'parent.js') {
    content = content.replaceAll("'http://127.0.0.1:4174'", JSON.stringify(runnerOrigin));
    if (content.includes('127.0.0.1')) throw new Error('Unreplaced loopback origin in parent.js');
  }
  if (source === 'runner.js') {
    content = content.replaceAll("'http://127.0.0.1:4173'", JSON.stringify(parentOrigin));
    content = content.replaceAll("'http://127.0.0.1:4173/navigation-target.html'", JSON.stringify(parentOrigin + '/navigation-target.html'));
    if (content.includes('127.0.0.1')) throw new Error('Unreplaced loopback origin in runner.js');
  }
  if (source === 'worker-probe.js') {
    content = content.replaceAll('http://127.0.0.1:4174', runnerOrigin);
    content = content.replaceAll('ws://127.0.0.1:4174', runnerOrigin.replace(/^https:/u, 'wss:'));
    if (content.includes('127.0.0.1') || content.includes('ws://')) throw new Error('Unreplaced or insecure probe origin in worker-probe.js');
  }
  await writeFile(join(outDir, destination), content);
}

const common = ['  X-Content-Type-Options: nosniff', '  Referrer-Policy: no-referrer', '  Cache-Control: no-store'];
const parentCsp = ["default-src 'none'", "base-uri 'none'", "object-src 'none'", "form-action 'none'", "script-src 'self'", "style-src 'self'", 'frame-src ' + runnerOrigin, "connect-src 'none'", "worker-src 'none'", "frame-ancestors 'none'"].join('; ');
const runnerCsp = ["default-src 'none'", "base-uri 'none'", "object-src 'none'", "form-action 'none'", "script-src 'self'", "style-src 'self'", "connect-src 'none'", "worker-src 'self'", 'frame-ancestors ' + parentOrigin].join('; ');
const workerCsp = ["default-src 'none'", "script-src 'self'", "connect-src 'none'", "worker-src 'none'", "object-src 'none'", "base-uri 'none'"].join('; ');
const headers = target === 'parent'
  ? ['/*', '  Content-Security-Policy: ' + parentCsp, ...common, ''].join('\n')
  : ['/*', '  Content-Security-Policy: ' + runnerCsp, ...common, '', '/worker-probe.js', '  Content-Security-Policy: ' + workerCsp, ...common, '', '/lifecycle-worker.js', '  Content-Security-Policy: ' + workerCsp, ...common, ''].join('\n');
await writeFile(join(outDir, '_headers'), headers);
console.log('Built ' + target + ' site at ' + outDir);
console.log('Parent origin: ' + parentOrigin);
console.log('Runner origin: ' + runnerOrigin);
