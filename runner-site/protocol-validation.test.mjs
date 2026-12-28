import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const schema = JSON.parse(await readFile(resolve(here, 'protocol.schema.json'), 'utf8'));
const UUID_V4 = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-4[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$/;
const NONCE = /^[A-Za-z0-9_-]{43}$/;
const utf8Bytes = (value) => new TextEncoder().encode(value).byteLength;
const exactKeys = (value, keys) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const actual = Object.keys(value).sort();
  return actual.length === keys.length && actual.every((key, i) => key === [...keys].sort()[i]);
};

/**
 * Small dependency-free runtime envelope validator.
 * Contextual checks (frame identity, nonce equality, replay/state tracking)
 * must still be enforced by the future message bridge.
 */
export function validateEnvelope(message) {
  if (!message || typeof message !== 'object' || Array.isArray(message) || typeof message.type !== 'string') return false;

  switch (message.type) {
    case 'INIT':
    case 'READY':
      return exactKeys(message, ['type', 'protocolVersion', 'nonce']) &&
        message.protocolVersion === 1 &&
        typeof message.nonce === 'string' && NONCE.test(message.nonce);
    case 'RUN':
      return exactKeys(message, ['type', 'id', 'language', 'source']) &&
        typeof message.id === 'string' && UUID_V4.test(message.id) &&
        (message.language === 'javascript' || message.language === 'python') &&
        typeof message.source === 'string' && utf8Bytes(message.source) <= 65536;
    case 'CANCEL':
      return exactKeys(message, ['type', 'id']) &&
        typeof message.id === 'string' && UUID_V4.test(message.id);
    case 'RESULT':
      return exactKeys(message, ['type', 'id', 'output']) &&
        typeof message.id === 'string' && UUID_V4.test(message.id) &&
        typeof message.output === 'string' && utf8Bytes(message.output) <= 65536;
    case 'ERROR':
      return exactKeys(message, ['type', 'id', 'message']) &&
        typeof message.id === 'string' && UUID_V4.test(message.id) &&
        typeof message.message === 'string' && utf8Bytes(message.message) <= 2048;
    case 'LIMIT':
      return exactKeys(message, ['type', 'id', 'reason']) &&
        typeof message.id === 'string' && UUID_V4.test(message.id) &&
        ['timeout', 'source-limit', 'output-limit', 'busy', 'cancelled', 'runtime-failure'].includes(message.reason);
    default:
      return false;
  }
}

const id = '123e4567-e89b-42d3-a456-426614174000';
const nonce = 'A'.repeat(43);

test('schema is valid JSON and declares all seven message definitions', () => {
  assert.equal(schema.$schema, 'https://json-schema.org/draft/2020-12/schema');
  assert.deepEqual(Object.keys(schema.$defs).sort(), ['cancel', 'error', 'init', 'limit', 'nonce', 'ready', 'requestId', 'result', 'run'].sort());
  assert.equal(schema.oneOf.length, 7);
});

test('accepts each supported message envelope', () => {
  const valid = [
    { type: 'INIT', protocolVersion: 1, nonce },
    { type: 'READY', protocolVersion: 1, nonce },
    { type: 'RUN', id, language: 'javascript', source: 'console.log(1)' },
    { type: 'CANCEL', id },
    { type: 'RESULT', id, output: '1' },
    { type: 'ERROR', id, message: 'Runtime error' },
    { type: 'LIMIT', id, reason: 'timeout' }
  ];
  for (const message of valid) assert.equal(validateEnvelope(message), true, message.type);
});

test('rejects unknown types, arrays, null, and non-objects', () => {
  for (const value of [null, [], 'RUN', 3, { type: 'ADMIN' }]) assert.equal(validateEnvelope(value), false);
});

test('rejects unexpected fields and missing required fields', () => {
  assert.equal(validateEnvelope({ type: 'RUN', id, language: 'javascript', source: '', token: 'secret' }), false);
  assert.equal(validateEnvelope({ type: 'RUN', id, language: 'javascript' }), false);
  assert.equal(validateEnvelope({ type: 'CANCEL', id, extra: true }), false);
});

test('validates UUID v4 request identifiers', () => {
  assert.equal(validateEnvelope({ type: 'CANCEL', id }), true);
  assert.equal(validateEnvelope({ type: 'CANCEL', id: 'not-a-uuid' }), false);
  assert.equal(validateEnvelope({ type: 'CANCEL', id: '123e4567-e89b-12d3-a456-426614174000' }), false);
});

test('validates protocol version and nonce shape', () => {
  assert.equal(validateEnvelope({ type: 'INIT', protocolVersion: 1, nonce }), true);
  assert.equal(validateEnvelope({ type: 'INIT', protocolVersion: 2, nonce }), false);
  assert.equal(validateEnvelope({ type: 'READY', protocolVersion: 1, nonce: 'short' }), false);
});

test('allows exactly 65,536 UTF-8 bytes and rejects one byte over for source', () => {
  assert.equal(validateEnvelope({ type: 'RUN', id, language: 'python', source: 'a'.repeat(65536) }), true);
  assert.equal(validateEnvelope({ type: 'RUN', id, language: 'python', source: 'a'.repeat(65537) }), false);
  assert.equal(validateEnvelope({ type: 'RUN', id, language: 'python', source: '😀'.repeat(16384) }), true);
  assert.equal(utf8Bytes('😀'.repeat(16385)), 65540);
  assert.equal(validateEnvelope({ type: 'RUN', id, language: 'python', source: '😀'.repeat(16385) }), false);
});

test('bounds output and error text by UTF-8 bytes', () => {
  assert.equal(validateEnvelope({ type: 'RESULT', id, output: 'x'.repeat(65536) }), true);
  assert.equal(validateEnvelope({ type: 'RESULT', id, output: 'x'.repeat(65537) }), false);
  assert.equal(validateEnvelope({ type: 'ERROR', id, message: 'e'.repeat(2048) }), true);
  assert.equal(validateEnvelope({ type: 'ERROR', id, message: 'e'.repeat(2049) }), false);
});

test('rejects unsupported languages and limit reason codes', () => {
  assert.equal(validateEnvelope({ type: 'RUN', id, language: 'ruby', source: '' }), false);
  assert.equal(validateEnvelope({ type: 'LIMIT', id, reason: 'network' }), false);
});

test('rejects non-string source and output values', () => {
  assert.equal(validateEnvelope({ type: 'RUN', id, language: 'javascript', source: { code: 'x' } }), false);
  assert.equal(validateEnvelope({ type: 'RESULT', id, output: ['x'] }), false);
});
