import test from 'node:test';
import assert from 'node:assert/strict';
import { createFrameSession } from './frame-session.mjs';
import { acceptReady } from './protocol-state.mjs';

const origin = 'http://127.0.0.1:4174';
const nonceA = 'a'.repeat(43);
const nonceB = 'b'.repeat(43);

function frame(source) {
  return { contentWindow: source };
}

test('new frame session captures its own Window reference and nonce', () => {
  const oldWindow = {};
  const newWindow = {};
  const oldSession = createFrameSession({
    frame: frame(oldWindow), expectedOrigin: origin, nonce: nonceA
  });
  const newSession = createFrameSession({
    frame: frame(newWindow), expectedOrigin: origin, nonce: nonceB
  });

  assert.equal(oldSession.acceptsSource(oldWindow), true);
  assert.equal(newSession.acceptsSource(newWindow), true);
  assert.equal(newSession.acceptsSource(oldWindow), false);
  assert.equal(newSession.state.nonce, nonceB);
  assert.equal(newSession.state.expectedSource, newWindow);
});

test('disposed frame session rejects messages even if its old Window sends them', () => {
  const oldWindow = {};
  const session = createFrameSession({
    frame: frame(oldWindow), expectedOrigin: origin, nonce: nonceA
  });
  assert.equal(session.acceptsSource(oldWindow), true);
  assert.equal(session.dispose(), true);
  assert.equal(session.isActive(), false);
  assert.equal(session.acceptsSource(oldWindow), false);
  assert.equal(session.dispose(), false);
});

test('old frame READY cannot establish a replacement session', () => {
  const oldWindow = {};
  const newWindow = {};
  const oldSession = createFrameSession({
    frame: frame(oldWindow), expectedOrigin: origin, nonce: nonceA
  });
  const newSession = createFrameSession({
    frame: frame(newWindow), expectedOrigin: origin, nonce: nonceB
  });
  oldSession.dispose();

  const oldReady = {
    source: oldWindow, origin,
    data: { type: 'READY', protocolVersion: 1, nonce: nonceA }
  };
  const replayWithOldNonce = {
    source: newWindow, origin,
    data: { type: 'READY', protocolVersion: 1, nonce: nonceA }
  };
  const validNewReady = {
    source: newWindow, origin,
    data: { type: 'READY', protocolVersion: 1, nonce: nonceB }
  };

  assert.equal(newSession.acceptsSource(oldReady.source), false);
  assert.equal(acceptReady(newSession.state, oldReady), false);
  assert.equal(acceptReady(newSession.state, replayWithOldNonce), false);
  assert.equal(acceptReady(newSession.state, validNewReady), true);
});
