/**
 * End-to-end test of the complete calibration scenario (master prompt, section 31).
 *
 * The test drives the real interface of the production build:
 *
 *   1. Open LAB DEVICE.            9. Review the results.
 *   2. Register the HPLC.         10. Review the graphs.
 *   3. Save the instrument.       11. Submit for approval.
 *   4. Open the details.          12. Approve.
 *   5. Start the calibration.     13. Generate the PDF.
 *   6. Enter the nine datasets.   14. Close the application.
 *   7. Enter 30 flow readings.    15. Reopen the application.
 *   8. Execute the calibration.   16. Verify that the data persisted.
 *
 * Two laboratory prerequisites are completed first through the interface as well: the
 * manager approves the acceptance criteria and records the compatibility review of
 * the instrument. Without them the overall result stays "pending review" and the
 * application refuses to issue an official decision.
 */
import fs from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, test } from './helpers/app';
import {
  EXPECTED_GRAPHS,
  EXPECTED_READINGS,
  EXPECTED_RESULTS,
  HPLC_DATA,
  TEST_CODES,
} from './data/hplc';
import {
  ENGINEER,
  MANAGER,
  countWhere,
  expectMessage,
  fillTest,
  navigate,
  openApp,
  readStore,
  selectTest,
  setField,
  switchProfile,
  trackErrors,
} from './helpers/app';

interface StoredSession extends Record<string, unknown> {
  id: string;
  calibrationId: string;
  status: string;
  overallStatus: string;
  officialDecision: string;
  revision: number;
  workflow: { step: number; status: string }[];
}

/** Approves every criterion that is pending technical approval, on every page. */
async function approvePendingCriteria(page: Page): Promise<void> {
  await expect(page.getByRole('table')).toBeVisible();
  await expect(page.locator('button[aria-label="Approve"]').first()).toBeVisible();
  const sizeChanger = page.locator('.ant-pagination-options .ant-select-selector');
  if ((await sizeChanger.count()) > 0) {
    await sizeChanger.click();
    await page
      .locator('.ant-select-item-option')
      .filter({ hasText: /^50 \/ page$/ })
      .click();
  }
  for (let pass = 0; pass < 5; pass += 1) {
    for (;;) {
      const enabled = page
        .getByRole('table')
        .locator('button[aria-label="Approve"]:not([disabled])');
      if ((await enabled.count()) === 0) break;
      await enabled.first().click();
      const dialog = page.getByRole('dialog', { name: 'Approve acceptance criterion' });
      await expect(dialog).toBeVisible();
      await dialog.getByRole('textbox').first().fill('Approved for the calibration');
      await dialog.getByRole('button', { name: 'Approve' }).click();
      await expect(dialog).toBeHidden();
    }
    const next = page.locator('li.ant-pagination-next');
    if (
      (await next.count()) === 0 ||
      (await next.locator('.ant-pagination-disabled').count()) > 0
    ) {
      break;
    }
    await next.click();
  }
}

test('the sixteen-step calibration scenario', async ({ page, context }) => {
  const errors = trackErrors(page);

  // ---- Laboratory prerequisites --------------------------------------------
  await openApp(page);
  await switchProfile(page, MANAGER);
  await navigate(page, 'Acceptance Criteria');
  await approvePendingCriteria(page);
  expect(
    await countWhere(
      page,
      'acceptance_criteria',
      (criterion) => criterion.approvalStatus === 'PENDING_TECHNICAL_APPROVAL',
    ),
  ).toBe(0);

  // ---- 1. Open LAB DEVICE ---------------------------------------------------
  await switchProfile(page, ENGINEER);
  await navigate(page, 'LAB DEVICE');
  await expect(page.getByRole('heading', { name: 'LAB DEVICE' })).toBeVisible();

  // ---- 2. Register the HPLC and 3. save the instrument ----------------------
  await page.getByRole('button', { name: 'Add instrument' }).first().click();
  const form = page.getByRole('dialog', { name: 'Add instrument' });
  await form.getByLabel('Model').fill('Series 200');
  await form.getByLabel('Serial number').fill('PE-2026-0001');
  await form.getByLabel('Instrument ID').fill('HPLC-01');
  await form.getByLabel('SOP number').fill('SOP-HPLC-01');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form).toBeHidden();
  await expect(page.getByText('PE-2026-0001')).toBeVisible();
  const [device] = await readStore<{ id: string; model: string; sopNumber: string }>(
    page,
    'devices',
  );
  expect(device?.model).toBe('Series 200');
  expect(device?.sopNumber).toBe('SOP-HPLC-01');

  // ---- 4. Open the details; the manager records the compatibility review ----
  await page.getByRole('button', { name: 'View' }).click();
  const drawer = page.getByRole('dialog', { name: 'Instrument details' });
  await expect(drawer.getByText('PE-2026-0001')).toBeVisible();
  await drawer.getByRole('button', { name: 'Close' }).click();
  await expect(drawer).toBeHidden();

  await switchProfile(page, MANAGER);
  await page.getByRole('button', { name: 'View' }).click();
  await drawer.getByRole('button', { name: 'Compatibility review' }).click();
  const review = page.getByRole('dialog', { name: 'Technical compatibility review' });
  // The only calibration method of the laboratory is proposed by the form.
  await expect(review.locator('.ant-select-selection-item')).toContainText('HPLC-CAL-9T');
  await review.getByRole('radio', { name: 'Verified' }).check();
  await review.getByLabel('Review note').fill('Method verified for this instrument');
  await expectMessage(page, 'Compatibility review recorded', () =>
    review.getByRole('button', { name: 'Save review' }).click(),
  );
  await expect(review).toBeHidden();
  await drawer.getByRole('button', { name: 'Close' }).click();

  // ---- 5. Start the calibration ---------------------------------------------
  await switchProfile(page, ENGINEER);
  await page.getByRole('button', { name: 'Start Calibration' }).click();
  await expect(page).toHaveURL(/#\/calibration-records\/[0-9a-f-]+$/);
  const sessionPath = new URL(page.url()).hash.slice(1);
  // The previous page stays visible until the route of the session is loaded.
  const heading = page.getByRole('heading', { level: 1, name: /^CAL-\d{4}-\d{4}$/ });
  await expect(heading).toBeVisible();
  const calibrationId = (await heading.textContent())?.trim() ?? '';

  // Workflow steps 1 to 3.
  await page.getByRole('button', { name: 'Confirm instrument verification' }).click();
  await setField(page, 'Temperature (°C)', '22.4');
  await setField(page, 'Relative humidity (%)', '48');
  await setField(page, 'Ambient pressure (hPa)', '1008');
  await page.getByRole('button', { name: 'Confirm environmental verification' }).click();
  await page.getByRole('button', { name: 'Confirm test selection' }).click();
  await expect(page.getByText('Calculation progress')).toBeVisible();

  // ---- 6. Enter the nine datasets and 7. the 30 flow-rate readings ----------
  for (const code of TEST_CODES) {
    await selectTest(page, code);
    await fillTest(page, HPLC_DATA[code]);
    await expectMessage(page, 'Raw data saved', () =>
      page.getByRole('button', { name: 'Save data' }).click(),
    );
  }
  expect(await countWhere(page, 'raw_readings', () => true)).toBe(EXPECTED_READINGS);
  expect(await countWhere(page, 'raw_readings', (reading) => reading.testCode === 'HPLC-01')).toBe(
    30,
  );
  // The form is complete and ready for the calculation.
  await selectTest(page, 'HPLC-01');
  await expect(page.getByText('The data are complete and ready for the calculation')).toBeVisible();

  // ---- 8. Execute the calibration -------------------------------------------
  await expectMessage(page, 'Calculation run completed', () =>
    page.getByRole('button', { name: 'Run calculation' }).click(),
  );
  await expect(page.getByText('9 of 9 tests calculated')).toBeVisible();
  await expect(page.getByText('Result of the last run')).toBeVisible();
  expect(await countWhere(page, 'calculated_results', () => true)).toBe(EXPECTED_RESULTS);
  expect(await countWhere(page, 'calibration_graphs', () => true)).toBe(EXPECTED_GRAPHS);

  // ---- 9. Review the results and 10. the graphs -----------------------------
  for (const code of TEST_CODES) {
    await selectTest(page, code);
    const item = page.getByRole('listitem').filter({ hasText: code });
    await expect(item.getByText('PASS', { exact: true })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Acceptance limit' })).toBeVisible();
    await expect(page.getByText('Meets').first()).toBeVisible();
    await page.getByRole('tab', { name: 'Graphs' }).click();
    await expect(page.locator('canvas').first()).toBeVisible();
    await page.getByRole('tab', { name: 'Calculated values' }).click();
  }

  // ---- 11. Submit for approval ----------------------------------------------
  await page.getByRole('button', { name: 'Submit for review' }).first().click();
  await setField(page, 'Technical remarks', 'All nine tests executed; no deviation.');
  await setField(page, 'Raw data archive location', 'Archive cabinet A · shelf 3');
  await setField(page, 'Graph / chromatogram attachments', 'Chromatograms CH-01 … CH-09');
  await page
    .getByRole('checkbox', {
      name: 'I have reviewed the calculations and the graphs of the nine tests.',
    })
    .check();
  await expectMessage(page, 'Calibration submitted for review', () =>
    page.locator('form').getByRole('button', { name: 'Submit for review' }).click(),
  );

  // ---- 12. Technical review and approval by the manager ---------------------
  await switchProfile(page, MANAGER);
  for (const item of ['Raw data', 'Calculations', 'Graphs', 'Acceptance criteria', 'Attachments']) {
    await page.getByRole('checkbox', { name: item, exact: true }).check();
  }
  await setField(
    page,
    'Overall assessment',
    'Raw data, calculations, graphs and criteria reviewed.',
  );
  await expectMessage(page, 'Technical review completed', () =>
    page.getByRole('button', { name: 'Complete technical review' }).click(),
  );

  await page.getByText('10. Manager approval').click();
  // The accessible name of the button starts with the name of its icon.
  await page.getByRole('button', { name: /Approve$/ }).click();
  const approval = page.getByRole('dialog', { name: 'Approve calibration' });
  await approval.getByLabel('Approval note').fill('Approved after technical review');
  await approval
    .getByRole('checkbox', { name: 'I confirm this approval with the active local profile.' })
    .check();
  await expectMessage(page, 'Calibration approved', () =>
    approval.getByRole('button', { name: /Approve$/ }).click(),
  );
  await expect(approval).toBeHidden();
  await expect(page.getByText('Official PASS').first()).toBeVisible();

  // ---- 13. Generate the PDF --------------------------------------------------
  await page.getByText('11. Certificate generation').click();
  await page.getByRole('button', { name: 'Open the certificate' }).click();
  await expect(page).toHaveURL(/#\/calibration-reports\?session=[0-9a-f-]+&kind=CERTIFICATE$/);
  const downloadButton = page.getByRole('button', { name: 'DOWNLOAD PDF' });
  await expect(downloadButton).toBeEnabled({ timeout: 120_000 });
  await expect(page.getByText(/^Pages: \d+$/)).toBeVisible();
  // The PDF is rasterized page by page when the button is pressed, which takes a while
  // on a small machine; the confirmation message follows the download itself.
  const downloadPromise = page.waitForEvent('download', { timeout: 20 * 60_000 });
  await downloadButton.click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe(`CERT-${calibrationId}.pdf`);
  await expect(
    page
      .locator('.ant-message-notice')
      .filter({ hasText: `File saved: CERT-${calibrationId}.pdf` }),
  ).toHaveCount(1);
  const pdf = fs.readFileSync(await download.path());
  expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
  expect(pdf.byteLength).toBeGreaterThan(500_000);

  // ---- 14. Close the application and 15. reopen it ---------------------------
  await page.close();
  const reopened = await context.newPage();
  await openApp(reopened, sessionPath, MANAGER);

  // ---- 16. Verify that the data persisted -----------------------------------
  await expect(reopened.getByRole('heading', { level: 1 })).toHaveText(calibrationId ?? '');
  await reopened.getByText('10. Manager approval').click();
  await expect(
    reopened.getByText('This record is approved and locked. It can only be read.'),
  ).toBeVisible();
  await reopened.getByText('11. Certificate generation').click();
  await expect(reopened.getByText(/The certificate was issued on .* by /)).toBeVisible();

  const [session] = await readStore<StoredSession>(reopened, 'calibration_sessions');
  expect(session?.calibrationId).toBe(calibrationId);
  expect(session?.status).toBe('APPROVED');
  expect(session?.overallStatus).toBe('PASS');
  expect(session?.officialDecision).toBe('OFFICIAL_PASS');
  expect(session?.revision).toBe(1);
  expect(session?.workflow.every((step) => step.status === 'COMPLETE')).toBe(true);

  expect(await countWhere(reopened, 'calibration_tests', () => true)).toBe(9);
  expect(await countWhere(reopened, 'raw_readings', () => true)).toBe(EXPECTED_READINGS);
  expect(await countWhere(reopened, 'calculated_results', () => true)).toBe(EXPECTED_RESULTS);
  expect(await countWhere(reopened, 'calibration_graphs', () => true)).toBe(EXPECTED_GRAPHS);
  expect(await countWhere(reopened, 'approval_records', () => true)).toBe(3);

  const actions = (await readStore<{ action: string }>(reopened, 'audit_events')).map(
    (event) => event.action,
  );
  for (const action of ['CREATE', 'CALCULATE', 'SUBMIT', 'REVIEW', 'APPROVE', 'GENERATE_REPORT']) {
    expect(actions, `audit action ${action}`).toContain(action);
  }

  // The certificate is listed with its number and can be opened again.
  await navigate(reopened, 'Calibration Reports');
  await expect(reopened.getByText(`CERT-${calibrationId}`).first()).toBeVisible();

  expect(errors).toEqual([]);
});
