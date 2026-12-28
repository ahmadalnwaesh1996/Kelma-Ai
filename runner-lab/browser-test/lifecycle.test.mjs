import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(12000);
  await page.goto('http://127.0.0.1:4173', { waitUntil: 'domcontentloaded' });

  await page.waitForFunction(() =>
    document.querySelector('#status')?.textContent.includes('READY accepted')
  );

  // Verify the browser-enforced sandbox and Worker CSP outcomes, not just
  // the Node-side envelope validators.
  await page.waitForFunction(() =>
    document.querySelector('#status')?.textContent.includes('Worker policy probe:')
  );
  const initialStatus = await page.locator('#status').innerText();
  assert.match(initialStatus, /SecurityError/u, 'Top navigation must be rejected by the sandbox');
  for (const directive of ['fetch: CSP_BLOCKED', 'xhr: CSP_BLOCKED', 'websocket: CSP_BLOCKED', 'eventsource: CSP_BLOCKED', 'remote-module-import: CSP_BLOCKED']) {
    assert.ok(initialStatus.includes(directive), `Expected browser CSP result: ${directive}`);
  }
  assert.equal(page.url(), 'http://127.0.0.1:4173/', 'The parent page must not be replaced by the navigation sentinel');

  await page.getByRole('button', { name: 'Start Worker lifecycle observation' }).click();
  await page.waitForFunction(() =>
    document.querySelector('#status')?.textContent.includes('Lifecycle Worker connected')
  );

  // A frame session may start only one lifecycle Worker; replaying a valid
  // envelope with a fresh port must not create a second Worker.
  const duplicateMessages = await page.evaluate(async () => {
    const frame = document.querySelector('#runner');
    const nonce = new URL(frame.src).searchParams.get('nonce');
    const channel = new MessageChannel();
    let received = 0;
    channel.port1.onmessage = () => { received += 1; };
    channel.port1.start();
    frame.contentWindow.postMessage({
      type: 'LIFECYCLE_CONNECT',
      protocolVersion: 1,
      nonce
    }, 'http://127.0.0.1:4174', [channel.port2]);
    await new Promise(resolve => setTimeout(resolve, 700));
    channel.port1.close();
    return received;
  });
  assert.equal(duplicateMessages, 0, 'A replayed lifecycle connection must not start a second Worker');

  // Allow at least one 500 ms heartbeat to reach the parent before removing the iframe.
  await page.waitForTimeout(1100);
  const recreateButton = page.getByRole('button', { name: 'Recreate isolated frame session' });
  await recreateButton.click();
  assert.equal(await recreateButton.isDisabled(), true, 'Frame recreation must stay locked during the observation window');

  await page.waitForFunction(() =>
    document.querySelector('#status')?.textContent.includes('LIFECYCLE OBSERVATION:')
  , null, { timeout: 8000 });
  await page.waitForFunction(() =>
    document.querySelector('#status')?.textContent.includes('READY accepted')
  );
  assert.equal(await recreateButton.isDisabled(), false, 'Frame recreation must unlock after observation completes');

  const status = await page.locator('#status').innerText();
  const observed = status.includes('received ') || status.includes('no heartbeat received');
  assert.equal(observed, true, 'Expected a bounded post-removal MessagePort observation result');
  console.log('BROWSER_LIFECYCLE_OBSERVATION:', status);
} finally {
  await browser.close();
}
