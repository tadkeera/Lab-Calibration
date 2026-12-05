/**
 * Missing data, invalid values and division by zero (master prompt, section 31).
 *
 * The three situations are the ones an operator meets when a dataset is not usable:
 *
 *   - a value is missing: the draft can be saved, the form lists what is missing and
 *     the test is blocked when the calibration is run;
 *   - a value is impossible (outside the plausible range): nothing is written;
 *   - a denominator is zero: the test is blocked with the reason instead of storing an
 *     infinite or undefined value, and it is calculated once the reading is corrected.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './helpers/app';
import { HPLC_DATA, type TestDataset } from './data/hplc';
import {
  countWhere,
  expectMessage,
  fillTest,
  openApp,
  readStore,
  selectTest,
  setField,
  startSession,
  trackErrors,
} from './helpers/app';

const save = (page: Page) => page.getByRole('button', { name: 'Save data' }).click();
const run = (page: Page) => page.getByRole('button', { name: 'Run calculation' }).click();

test('missing values are listed, can be highlighted and block the calculation', async ({
  page,
}) => {
  const errors = trackErrors(page);
  await openApp(page);
  await startSession(page);

  // Only two of the required values of HPLC-02 are entered.
  await selectTest(page, 'HPLC-02');
  await setField(page, 'Detector / lamp type', 'Deuterium lamp');
  await setField(page, 'Inspection date', { date: '2026-12-04' });
  await expectMessage(page, 'Raw data saved', save.bind(null, page));

  // The form states that the dataset is not ready and lists every missing value.
  await expect(page.getByText(/problems? must be resolved/)).toBeVisible();
  await page.getByRole('button', { name: /Problem details/ }).click();
  await expect(page.getByText('Lamp identification: a value is required.')).toBeVisible();
  await expect(
    page.getByText('UV lamp record · Accumulated operating hours: a value is required.'),
  ).toBeVisible();

  // "Highlight missing values" marks the empty controls.
  await page.getByRole('button', { name: 'Highlight missing values' }).click();
  expect(
    await page.locator('.ant-input-status-error, .ant-input-number-status-error').count(),
  ).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Hide missing values' }).click();

  // Running the calibration does not calculate the incomplete test.
  await expectMessage(page, 'Calculation run completed', run.bind(null, page));
  await expect(page.getByText('Result of the last run')).toBeVisible();
  await expect(page.getByText(/HPLC-02: .*a value is required/)).toBeVisible();
  await expect(
    page.getByRole('listitem').filter({ hasText: 'HPLC-02' }).getByText('NOT EXECUTED'),
  ).toBeVisible();
  expect(await countWhere(page, 'calculated_results', () => true)).toBe(0);

  const [session] = await readStore<{ overallStatus: string; status: string }>(
    page,
    'calibration_sessions',
  );
  expect(session?.overallStatus).not.toBe('PASS');
  expect(session?.status).toBe('IN_PROGRESS');
  expect(errors).toEqual([]);
});

test('a value outside the plausible range is refused and nothing is written', async ({ page }) => {
  const errors = trackErrors(page);
  await openApp(page);
  await startSession(page);

  // The elapsed time of a flow-rate reading cannot be negative.
  await selectTest(page, 'HPLC-01');
  await page.getByLabel('1.0 mL/min · reading 1 · Elapsed time').fill('-5');
  await expect(page.getByText(/problems? must be resolved/)).toBeVisible();

  const notices = page.locator('.ant-message-notice').filter({ hasText: 'Invalid test data' });
  await expect(notices).toHaveCount(0);
  await save(page);
  await expect(notices).toHaveCount(1);

  // The rejected dataset left no trace: neither a reading nor a changed test record.
  expect(await countWhere(page, 'raw_readings', () => true)).toBe(0);
  const tests = await readStore<{ testCode: string; status: string }>(page, 'calibration_tests');
  expect(tests.find((test) => test.testCode === 'HPLC-01')?.status).toBe('NOT_STARTED');

  // The corrected value is accepted.
  // A draft keeps every row of the table; only the corrected row carries a value.
  await page.getByLabel('1.0 mL/min · reading 1 · Elapsed time').fill('10');
  await expectMessage(page, 'Raw data saved', save.bind(null, page));
  expect(await countWhere(page, 'raw_readings', () => true)).toBe(30);
  expect(
    await countWhere(
      page,
      'raw_readings',
      (reading: { values: Record<string, unknown> }) => reading.values.timeMin !== null,
    ),
  ).toBe(1);
  expect(errors).toEqual([]);
});

test('a zero denominator blocks the test instead of storing an infinite value', async ({
  page,
}) => {
  const errors = trackErrors(page);
  await openApp(page);
  await startSession(page);

  // The composition of a pump pair is the response between the 0% and the 100% response.
  // With equal responses the denominator is zero.
  await selectTest(page, 'HPLC-09');
  const dataset: TestDataset = structuredClone(HPLC_DATA['HPLC-09']);
  const row = dataset.cells['A+B · 10%'];
  if (!row) throw new Error('The dataset of HPLC-09 has no row A+B · 10%');
  row['Response at 100%'] = row['Response at 0%'] ?? '100';
  await fillTest(page, dataset);

  await expect(page.getByText(/problems? must be resolved/)).toBeVisible();
  await page.getByRole('button', { name: /Problem details/ }).click();
  await expect(page.getByText(/the 0% and 100% responses are equal/)).toBeVisible();

  // The draft is stored, but the test is not calculated.
  await expectMessage(page, 'Raw data saved', save.bind(null, page));
  await expectMessage(page, 'Calculation run completed', run.bind(null, page));
  await expect(page.getByText(/HPLC-09: .*the 0% and 100% responses are equal/)).toBeVisible();
  await expect(
    page.getByRole('listitem').filter({ hasText: 'HPLC-09' }).getByText('NOT EXECUTED'),
  ).toBeVisible();
  expect(
    await countWhere(page, 'calculated_results', (result) => result.testCode === 'HPLC-09'),
  ).toBe(0);

  // No stored value is infinite, undefined or not a number.
  const results = await readStore<{ value: number | null }>(page, 'calculated_results');
  for (const result of results) {
    expect(result.value === null || Number.isFinite(result.value)).toBe(true);
  }

  // Once the reading is corrected the test is calculated. A run opens the results
  // of the session, so the form is shown again through its tab.
  await selectTest(page, 'HPLC-09');
  await page.getByRole('tab', { name: /^Data entry/ }).click();
  await page.getByLabel('A+B · 10% · Response at 100%').fill('1100');
  await expectMessage(page, 'Raw data saved', save.bind(null, page));
  await expectMessage(page, 'Calculation run completed', run.bind(null, page));
  await expect(
    page.getByRole('listitem').filter({ hasText: 'HPLC-09' }).getByText('PASS', { exact: true }),
  ).toBeVisible();
  expect(
    await countWhere(page, 'calculated_results', (result) => result.testCode === 'HPLC-09'),
  ).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
