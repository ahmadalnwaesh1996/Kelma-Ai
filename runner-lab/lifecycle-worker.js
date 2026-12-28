let sequence = 0;
let started = false;
let heartbeatTimer = null;
let port = null;

self.addEventListener('message', (event) => {
  if (started || event.data?.type !== 'START' || event.ports.length !== 1) return;
  port = event.ports[0];
  if (!port || typeof port.postMessage !== 'function') return;
  started = true;
  port.start();
  port.postMessage({ type: 'LIFECYCLE_WORKER_READY' });
  heartbeatTimer = setInterval(() => {
    sequence += 1;
    try {
      port.postMessage({ type: 'HEARTBEAT', sequence });
    } catch {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  }, 500);
});

self.addEventListener('close', () => {
  if (heartbeatTimer !== null) clearInterval(heartbeatTimer);
  try { port?.close(); } catch {}
});
