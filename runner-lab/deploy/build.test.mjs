import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./build.mjs', import.meta.url));
const root = fileURLToPath(new URL('..', import.meta.url));

async function build(target, parentOrigin, runnerOrigin) {
  const temp = await mkdtemp(join(dirname(script), '.build-test-'));
  const out = join(temp, 'output');
  const result = spawnSync(process.execPath, [script, target], {
    cwd: root, encoding: 'utf8',
    env: { ...process.env, PARENT_ORIGIN: parentOrigin, RUNNER_ORIGIN: runnerOrigin, OUT_DIR: out }
  });
  return { temp, out, result };
}

test('parent build rewrites runner origin and emits restrictive frame policy', async () => {
  const run = await build('parent', 'https://parent.example.pages.dev', 'https://runner.example.pages.dev');
  try {
    assert.equal(run.result.status, 0, run.result.stderr);
    const js = await readFile(join(run.out, 'parent.js'), 'utf8');
    const headers = await readFile(join(run.out, '_headers'), 'utf8');
    assert.match(js, /https:\/\/runner\.example\.pages\.dev/u);
    assert.doesNotMatch(js, /127\.0\.0\.1/u);
    assert.match(headers, /frame-src https:\/\/runner\.example\.pages\.dev/u);
    assert.match(headers, /frame-ancestors 'none'/u);
  } finally { await rm(run.temp, { recursive: true, force: true }); }
});

test('runner build rewrites parent and probe origins and uses secure WebSocket URL', async () => {
  const run = await build('runner', 'https://parent.example.pages.dev', 'https://runner.example.pages.dev');
  try {
    assert.equal(run.result.status, 0, run.result.stderr);
    const js = await readFile(join(run.out, 'runner.js'), 'utf8');
    const probe = await readFile(join(run.out, 'worker-probe.js'), 'utf8');
    const headers = await readFile(join(run.out, '_headers'), 'utf8');
    assert.match(js, /https:\/\/parent\.example\.pages\.dev/u);
    assert.match(probe, /https:\/\/runner\.example\.pages\.dev/u);
    assert.match(probe, /wss:\/\/runner\.example\.pages\.dev/u);
    assert.doesNotMatch(probe, /127\.0\.0\.1|ws:\/\//u);
    assert.match(headers, /frame-ancestors https:\/\/parent\.example\.pages\.dev/u);
    assert.match(headers, /worker-src 'self'/u);
  } finally { await rm(run.temp, { recursive: true, force: true }); }
});

test('build rejects missing, same-origin, and non-HTTPS configuration', async () => {
  const cases = [
    ['', 'https://runner.example.pages.dev'],
    ['https://same.example.pages.dev', 'https://same.example.pages.dev'],
    ['http://parent.example.pages.dev', 'https://runner.example.pages.dev']
  ];
  for (const pair of cases) {
    const run = await build('parent', pair[0], pair[1]);
    try { assert.notEqual(run.result.status, 0); }
    finally { await rm(run.temp, { recursive: true, force: true }); }
  }
});
