import test from 'node:test';
import assert from 'node:assert/strict';
import { acceptLifecycleConnect } from './lifecycle-protocol.mjs';

const parent = {};
const origin = 'http://127.0.0.1:4173';
const nonce = 'a'.repeat(43);
const port = { postMessage() {} };
const valid = {
  source: parent,
  origin,
  data: { type: 'LIFECYCLE_CONNECT', protocolVersion: 1, nonce },
  ports: [port]
};

test('accepts lifecycle connect only from the exact parent, origin, nonce, and one transferred port', () => {
  assert.equal(acceptLifecycleConnect(valid, { parentWindow: parent, parentOrigin: origin, nonce }), true);
});

test('rejects wrong parent, origin, and nonce', () => {
  const options = { parentWindow: parent, parentOrigin: origin, nonce };
  assert.equal(acceptLifecycleConnect({ ...valid, source: {} }, options), false);
  assert.equal(acceptLifecycleConnect({ ...valid, origin: 'https://elsewhere.test' }, options), false);
  assert.equal(acceptLifecycleConnect({ ...valid, data: { ...valid.data, nonce: 'b'.repeat(43) } }, options), false);
});

test('rejects malformed envelopes, extra keys, and invalid protocol versions', () => {
  const options = { parentWindow: parent, parentOrigin: origin, nonce };
  assert.equal(acceptLifecycleConnect({ ...valid, data: { ...valid.data, extra: true } }, options), false);
  assert.equal(acceptLifecycleConnect({ ...valid, data: { ...valid.data, protocolVersion: 2 } }, options), false);
  assert.equal(acceptLifecycleConnect({ ...valid, data: null }, options), false);
});

test('requires exactly one usable transferred MessagePort', () => {
  const options = { parentWindow: parent, parentOrigin: origin, nonce };
  assert.equal(acceptLifecycleConnect({ ...valid, ports: [] }, options), false);
  assert.equal(acceptLifecycleConnect({ ...valid, ports: [port, port] }, options), false);
  assert.equal(acceptLifecycleConnect({ ...valid, ports: [{}] }, options), false);
});
