/**
 * Mobile responsiveness (master prompt, section 31).
 *
 * On a phone the navigation becomes a drawer, the cards stack in one column and wide
 * tables scroll inside their own container. The page itself must never scroll
 * sideways, and every step of the calibration must remain reachable by touch.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './helpers/app';
import { HPLC_DATA } from './data/hplc';
import {
  expectMessage,
  fillTest,
  navigate,
  openApp,
  selectTest,
  setField,
  trackErrors,
} from './helpers/app';

test.use({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});

const WIDTH = 390;

/** Width in pixels by which the document is wider than the screen. */
function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

test('the calibration can be recorded on a phone', async ({ page }) => {
  const errors = trackErrors(page);
  await openApp(page);
  await expect(page.getByRole('button', { name: 'Toggle navigation' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Active profile' })).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

  // The primary navigation is a drawer that closes after a choice.
  await page.getByRole('button', { name: 'Toggle navigation' }).tap();
  const drawer = page.getByRole('dialog');
  await expect(drawer.getByRole('menuitem', { name: 'LAB DEVICE' })).toBeVisible();
  await drawer.getByRole('menuitem', { name: 'LAB DEVICE' }).tap();
  await expect(page.getByRole('heading', { level: 1, name: 'LAB DEVICE' })).toBeVisible();
  await expect(drawer).toBeHidden();

  // The form of a new instrument fits the screen.
  await page.getByRole('button', { name: 'Add instrument' }).first().tap();
  const form = page.getByRole('dialog', { name: 'Add instrument' });
  await expect(form).toBeVisible();
  const box = await form.boundingBox();
  expect(box).not.toBeNull();
  expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(WIDTH);
  await form.getByLabel('Model').fill('Series 200');
  await form.getByLabel('Serial number').fill('PE-2026-0200');
  await form.getByLabel('Instrument ID').fill('HPLC-01');
  await form.getByLabel('SOP number').fill('SOP-HPLC-01');
  await form.getByRole('button', { name: 'Save' }).tap();
  await expect(form).toBeHidden();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

  // The session is started and the first three steps are confirmed by touch.
  await page.getByRole('button', { name: 'Start Calibration' }).tap();
  const heading = page.getByRole('heading', { level: 1, name: /^CAL-\d{4}-\d{4}$/ });
  await expect(heading).toBeVisible();
  await page.getByRole('button', { name: 'Confirm instrument verification' }).tap();
  await setField(page, 'Temperature (°C)', '22.4');
  await setField(page, 'Relative humidity (%)', '48');
  await page.getByRole('button', { name: 'Confirm environmental verification' }).tap();
  await page.getByRole('button', { name: 'Confirm test selection' }).tap();
  await expect(page.getByText('Calculation progress')).toBeVisible();

  // The table of readings is wider than the screen and scrolls inside its container.
  await selectTest(page, 'HPLC-02');
  // Without a fixed header the table scrolls in its content element.
  const scroller = page.locator('.ant-table-body, .ant-table-content').first();
  await expect(scroller).toBeVisible();
  const scroll = await scroller.evaluate((element) => ({
    scrollWidth: element.scrollWidth,
    clientWidth: element.clientWidth,
    overflowX: getComputedStyle(element).overflowX,
  }));
  expect(scroll.overflowX).toBe('auto');
  expect(scroll.scrollWidth).toBeGreaterThan(scroll.clientWidth);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

  // Data entry and saving work on the phone.
  await fillTest(page, HPLC_DATA['HPLC-02']);
  await expectMessage(page, 'Raw data saved', () =>
    page.getByRole('button', { name: 'Save data' }).tap(),
  );

  // The other routes keep the same property.
  for (const [label, title] of [
    ['Dashboard', 'Calibration overview'],
    ['Acceptance Criteria', 'Acceptance criteria registry'],
    ['Settings', 'Settings'],
  ] as const) {
    await navigate(page, label);
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
  }
  expect(errors).toEqual([]);
});
