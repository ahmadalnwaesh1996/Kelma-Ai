import { createBridgeState } from './protocol-state.mjs';

export function createFrameSession({ frame, expectedOrigin, nonce }) {
  if (!frame || !frame.contentWindow) {
    throw new TypeError('frame must have a contentWindow');
  }
  const source = frame.contentWindow;
  const state = createBridgeState({
    expectedSource: source,
    expectedOrigin,
    nonce
  });
  let active = true;

  return {
    state,
    source,
    isActive() {
      return active;
    },
    acceptsSource(candidate) {
      return active && candidate === source;
    },
    dispose() {
      if (!active) return false;
      active = false;
      return true;
    }
  };
}
