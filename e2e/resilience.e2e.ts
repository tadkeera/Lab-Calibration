/**
 * Storage failures and backup failures (master prompt, section 31).
 *
 *   - a write that fails because the browser storage is full must leave the database
 *     exactly as it was, report the problem and allow a new attempt;
 *   - a backup file that is not a backup, that was modified after its hash was written
 *     or that comes from a newer database schema must never be restored.
 */
import fs from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, test } from './helpers/app';
import { HPLC_DATA } from './data/hplc';
import {
  ADMIN,
  countWhere,
  expectMessage,
  fillTest,
  navigate,
  openApp,
  readStore,
  selectTest,
  startSession,
  switchProfile,
  trackErrors,
} from './helpers/app';

const save = (page: Page) => page.getByRole('button', { name: 'Save data' }).click();

/** Makes every write to one IndexedDB store fail the way a full disk does. */
async function exhaustStorage(page: Page, storeName: string): Promise<void> {
  await page.evaluate((name) => {
    const original = IDBObjectStore.prototype.put;
    function patchedPut(this: IDBObjectStore, ...args: unknown[]) {
      if (this.name === name) {
        throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      }
      return (original as (...values: unknown[]) => IDBRequest).apply(this, args);
    }
    IDBObjectStore.prototype.put = patchedPut as typeof IDBObjectStore.prototype.put;
    Reflect.set(window, '__restorePut', () => {
      IDBObjectStore.prototype.put = original;
    });
  }, storeName);
}

async function releaseStorage(page: Page): Promise<void> {
  await page.evaluate(() => {
    (Reflect.get(window, '__restorePut') as () => void)();
  });
}

test('a full browser storage reports the failure and writes nothing', async ({ page }) => {
  const errors = trackErrors(page);
  await openApp(page);
  await startSession(page);
  await selectTest(page, 'HPLC-02');
  await fillTest(page, HPLC_DATA['HPLC-02']);

  const before = await readStore<{ id: string; updatedAt: string }>(page, 'calibration_tests');
  const auditBefore = await countWhere(page, 'audit_events', () => true);

  await exhaustStorage(page, 'raw_readings');
  await save(page);
  await expect(page.locator('.ant-message-notice').filter({ hasText: /quota/i })).toBeVisible();

  // The transaction was rolled back: no reading, no changed test record, no audit entry.
  expect(await countWhere(page, 'raw_readings', () => true)).toBe(0);
  const after = await readStore<{ id: string; updatedAt: string }>(page, 'calibration_tests');
  expect(after).toEqual(before);
  expect(await countWhere(page, 'audit_events', () => true)).toBe(auditBefore);

  // The application stays usable: the same data are saved once storage is available again.
  await releaseStorage(page);
  await expectMessage(page, 'Raw data saved', save.bind(null, page));
  expect(await countWhere(page, 'raw_readings', () => true)).toBe(1);
  expect(errors).toEqual([]);
});

test('a damaged, modified or newer backup file is never restored', async ({ page }) => {
  const errors = trackErrors(page);
  await openApp(page);
  await startSession(page);
  await switchProfile(page, ADMIN);
  await navigate(page, 'Backup & Restore');
  await expect(page.getByRole('heading', { level: 1, name: 'Backup & Restore' })).toBeVisible();

  // A valid backup of the current data, exported through the interface.
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export backup' }).click();
  const download = await downloadPromise;
  const backup = JSON.parse(fs.readFileSync(await download.path(), 'utf8')) as {
    format: string;
    schemaVersion: number;
    integrity: { payloadSha256: string | null };
    tables: Record<string, Record<string, unknown>[]>;
  };
  expect(backup.format).toBe('SBDMA-LAB-CALIBRATION-BACKUP');
  expect(backup.tables.devices?.length).toBe(1);

  const input = page.locator('input[type="file"]');
  const restoreButton = page.getByRole('button', { name: 'Restore (merge)' });

  // 1. A JSON file that is not a backup.
  await input.setInputFiles({
    name: 'notes.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"hello":"world"}'),
  });
  await expect(page.getByText('The file cannot be used')).toBeVisible();
  await expect(restoreButton).toHaveCount(0);

  // 2. A backup whose content was modified after the hash was written.
  const modified = structuredClone(backup);
  const device = modified.tables.devices?.[0];
  if (!device) throw new Error('The backup has no instrument to modify');
  device.model = 'Modified after the export';
  await input.setInputFiles({
    name: 'modified.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(modified)),
  });
  await expect(page.getByText('Hash mismatch')).toBeVisible();
  await expect(restoreButton).toBeDisabled();
  expect((await readStore<{ model: string }>(page, 'devices'))[0]?.model).toBe('Series 200');

  // 3. A backup taken from a newer database schema.
  const newer = structuredClone(backup);
  newer.schemaVersion += 1;
  await input.setInputFiles({
    name: 'newer.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(newer)),
  });
  await expect(page.getByText('Newer than the application')).toBeVisible();
  await expect(page.getByText(/taken from a newer database/)).toBeVisible();
  await expect(restoreButton).toBeDisabled();

  // 4. The untouched file is verified; a merge adds nothing and overwrites nothing.
  await input.setInputFiles({
    name: download.suggestedFilename(),
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await expect(page.getByText('Verified')).toBeVisible();
  await expect(restoreButton).toBeEnabled();
  await expectMessage(page, 'Backup restored', () => restoreButton.click());
  await expect(page.getByText(/0 records written, \d+ skipped/)).toBeVisible();
  expect((await readStore<{ model: string }>(page, 'devices'))[0]?.model).toBe('Series 200');
  expect(errors).toEqual([]);
});
