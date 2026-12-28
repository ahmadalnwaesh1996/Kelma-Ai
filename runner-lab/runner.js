const PARENT_ORIGIN = 'http://127.0.0.1:4173';
const status = document.querySelector('#status');
const nonce = new URL(location.href).searchParams.get('nonce');

if (typeof nonce === 'string' && /^[A-Za-z0-9_-]{43}$/u.test(nonce)) {
  window.parent.postMessage({
    type: 'READY',
    protocolVersion: 1,
    nonce
  }, PARENT_ORIGIN);
  status.textContent = 'READY message sent to the configured parent origin.';
} else {
  status.textContent = 'Handshake not started: nonce is missing or malformed.';
}
