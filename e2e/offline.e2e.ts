/**
 * Offline operation and browser refresh (master prompt, section 31).
 *
 * The application is a local-first progressive web application: after the first visit
 * every route, script, style and font is served by the service worker from the cache,
 * and every record is stored in IndexedDB. The test verifies that a refresh of the
 * browser and a complete loss of the network neither lose data nor block the work.
 */
import { expect, test } from '@playwright/test';
import { HPLC_DATA } from './data/hplc';
import {
  countWhere,
  expectMessage,
  fillTest,
  navigate,
  openApp,
  selectTest,
  startSession,
  trackErrors,
  waitForServiceWorker,
} from './helpers/app';

const OFFLINE_BANNER =
  'No network connection. The application keeps working: every entry is saved locally in this browser.';

test('a browser refresh and a network outage neither lose data nor block the work', async ({
  page,
  context,
}) => {
  const errors = trackErrors(page);
  const failed: string[] = [];
  page.on('requestfailed', (request) => failed.push(`${request.method()} ${request.url()}`));

  await openApp(page);
  await waitForServiceWorker(page);
  const { calibrationId } = await startSession(page);

  // Data entered while the workstation is online.
  await selectTest(page, 'HPLC-02');
  await fillTest(page, HPLC_DATA['HPLC-02']);
  await expectMessage(page, 'Raw data saved', () =>
    page.getByRole('button', { name: 'Save data' }).click(),
  );

  // ---- Browser refresh -------------------------------------------------------
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(calibrationId);
  await expect(page.getByText('Calculation progress')).toBeVisible();
  await selectTest(page, 'HPLC-02');
  await expect(page.getByLabel('Detector / lamp type')).toHaveValue('Deuterium lamp');
  await expect(page.getByLabel('UV lamp record · Accumulated operating hours')).toHaveValue('620');
  expect(await countWhere(page, 'raw_readings', () => true)).toBe(1);

  // ---- Without a network connection -------------------------------------------
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('official-header')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(calibrationId);
  await expect(page.getByTestId('connectivity')).toContainText('OFFLINE');
  await expect(page.getByText(OFFLINE_BANNER)).toBeVisible();

  // New data can still be entered and saved.
  await selectTest(page, 'HPLC-03');
  await fillTest(page, HPLC_DATA['HPLC-03']);
  await expectMessage(page, 'Raw data saved', () =>
    page.getByRole('button', { name: 'Save data' }).click(),
  );
  expect(await countWhere(page, 'raw_readings', () => true)).toBe(5);

  // Every route of the application opens from the cache.
  const routes: [string, string][] = [
    ['Dashboard', 'Calibration overview'],
    ['Acceptance Criteria', 'Acceptance criteria registry'],
    ['Audit History', 'Audit history'],
    ['Settings', 'Settings'],
    ['LAB DEVICE', 'LAB DEVICE'],
  ];
  for (const [label, heading] of routes) {
    await navigate(page, label);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
  }

  // The connection comes back: the indicator follows, the data are still there.
  await context.setOffline(false);
  await expect(page.getByTestId('connectivity')).toContainText('ONLINE');
  await expect(page.getByText(OFFLINE_BANNER)).toBeHidden();
  await navigate(page, 'Calibration Records');
  await expect(page.getByText(calibrationId)).toBeVisible();

  // Nothing was requested from the network while the workstation was offline.
  expect(failed).toEqual([]);
  expect(errors).toEqual([]);
});
