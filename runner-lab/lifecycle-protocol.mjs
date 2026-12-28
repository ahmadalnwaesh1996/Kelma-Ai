const NONCE = /^[A-Za-z0-9_-]{43}$/u;

export function acceptLifecycleConnect(event, {
  parentWindow,
  parentOrigin,
  nonce
}) {
  if (!event || event.source !== parentWindow || event.origin !== parentOrigin) return false;
  if (typeof nonce !== 'string' || !NONCE.test(nonce)) return false;
  const data = event.data;
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  const keys = Object.keys(data).sort();
  if (keys.length !== 3 ||
      keys[0] !== 'nonce' || keys[1] !== 'protocolVersion' || keys[2] !== 'type' ||
      data.type !== 'LIFECYCLE_CONNECT' ||
      data.protocolVersion !== 1 ||
      data.nonce !== nonce) return false;
  return Array.isArray(event.ports) && event.ports.length === 1 &&
    !!event.ports[0] && typeof event.ports[0].postMessage === 'function';
}
