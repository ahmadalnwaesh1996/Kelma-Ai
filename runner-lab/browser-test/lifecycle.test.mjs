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

  await page.getByRole('button', { name: 'Start Worker lifecycle observation' }).click();
  await page.waitForFunction(() =>
    document.querySelector('#status')?.textContent.includes('Lifecycle Worker connected')
  );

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
