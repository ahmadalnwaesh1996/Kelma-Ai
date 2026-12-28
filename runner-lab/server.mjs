import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

const ROOT = resolve('runner-lab');
const HOST = '127.0.0.1';
const PARENT_PORT = 4173;
const RUNNER_PORT = 4174;
const PARENT_ORIGIN = `http://${HOST}:${PARENT_PORT}`;
const RUNNER_ORIGIN = `http://${HOST}:${RUNNER_PORT}`;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8'
};

function createServer(role) {
  const isParent = role === 'parent';
  const port = isParent ? PARENT_PORT : RUNNER_PORT;
  const csp = isParent
    ? `default-src 'none'; base-uri 'none'; object-src 'none'; form-action 'none'; script-src 'self'; style-src 'self'; frame-src ${RUNNER_ORIGIN}; connect-src 'none'; worker-src 'none'; frame-ancestors 'none'`
    : `default-src 'none'; base-uri 'none'; object-src 'none'; form-action 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; worker-src 'self'; frame-ancestors ${PARENT_ORIGIN}`;

  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, `http://${HOST}:${port}`);
      const requested = url.pathname === '/' ? (isParent ? '/parent.html' : '/runner.html') : url.pathname;
      const allowed = isParent
        ? new Set(['/parent.html', '/parent.js', '/protocol-state.mjs', '/frame-session.mjs', '/navigation-target.html'])
        : new Set(['/runner.html', '/runner.js', '/worker-probe.js', '/worker-watchdog.mjs', '/lifecycle-worker.js', '/lifecycle-protocol.mjs']);
      if (!allowed.has(requested)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
      }

      const file = resolve(ROOT, '.' + requested);
      if (!file.startsWith(ROOT + sep)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      const body = await readFile(file);
      const workerCsp = "default-src 'none'; script-src 'self'; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'";
      res.writeHead(200, {
        'Content-Type': MIME[extname(file)] || 'application/octet-stream',
        'Content-Security-Policy': requested === '/worker-probe.js' || requested === '/lifecycle-worker.js'
          ? workerCsp
          : csp,
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
        'Cache-Control': 'no-store'
      });
      res.end(body);
    } catch {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Local lab server error');
    }
  }).listen(port, HOST, () => {
    console.log(`${role} origin: http://${HOST}:${port}`);
  });
}

createServer('parent');
createServer('runner');
console.log('Local handshake, fixed Worker CSP, navigation, and iframe Worker lifecycle probes. No user code execution.');
console.log('Press Ctrl+C to stop both local servers.');
