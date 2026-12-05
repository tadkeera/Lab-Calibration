/**
 * Accessibility (master prompt, section 31).
 *
 * Every page of the application is checked with axe-core against the WCAG 2.1 A and
 * AA rules. The pages are scanned in the state an operator works in: with data, with
 * the data-entry form open, with the results, and with the main dialogs open.
 */
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './helpers/app';
import { HPLC_DATA } from './data/hplc';
import {
  fillTest,
  navigate,
  openApp,
  selectTest,
  settle,
  startSession,
  switchProfile,
  ADMIN,
  MANAGER,
} from './helpers/app';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

async function expectAccessible(page: Page): Promise<void> {
  await settle(page);
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const violations = results.violations.map((violation) => {
    const targets = violation.nodes
      .slice(0, 4)
      .map((node) => node.target.join(' '))
      .join(' | ');
    return `${violation.id} (${violation.impact}): ${violation.help} — ${violation.nodes.length} element(s): ${targets}`;
  });
  expect(violations, violations.join('\n')).toEqual([]);
}

async function closeWithEscape(page: Page, times = 1): Promise<void> {
  for (let index = 0; index < times; index += 1) {
    await page.keyboard.press('Escape');
  }
  await settle(page);
}

const ROUTES: [name: string, path: string][] = [
  ['the dashboard', '/'],
  ['the instrument registry', '/lab-device'],
  ['the calibration records', '/calibration-records'],
  ['the calibration reports', '/calibration-reports'],
  ['the reference equipment', '/reference-equipment'],
  ['the approval center', '/approval-center'],
  ['the acceptance criteria', '/acceptance-criteria'],
  ['the audit history', '/audit-history'],
  ['the backup and restore page', '/backup-restore'],
  ['the settings', '/settings'],
];

for (const [name, path] of ROUTES) {
  test(`accessibility of ${name}`, async ({ page }) => {
    await openApp(page, path);
    await expectAccessible(page);
  });
}

test('accessibility of the data entry and of the results', async ({ page }) => {
  await openApp(page);
  await startSession(page);
  await selectTest(page, 'HPLC-02');
  await fillTest(page, HPLC_DATA['HPLC-02']);
  await expectAccessible(page);

  await page.getByRole('button', { name: 'Save data' }).click();
  await page.getByRole('button', { name: 'Run calculation' }).click();
  await expect(page.getByText('Result of the last run')).toBeVisible();
  await expectAccessible(page);
});

test('accessibility of the instrument dialogs', async ({ page }) => {
  await openApp(page, '/lab-device');
  await page.getByRole('button', { name: 'Add instrument' }).first().click();
  await expect(page.getByRole('dialog', { name: 'Add instrument' })).toBeVisible();
  await expectAccessible(page);
  await closeWithEscape(page);

  await startSession(page, 'PE-2026-0300');
  await navigate(page, 'LAB DEVICE');
  await page.getByRole('button', { name: /View$/ }).first().click();
  await expect(page.getByRole('dialog', { name: 'Instrument details' })).toBeVisible();
  await expectAccessible(page);
  await closeWithEscape(page);
});

test('accessibility of the compatibility review', async ({ page }) => {
  await openApp(page);
  await startSession(page, 'PE-2026-0301');
  await switchProfile(page, MANAGER);
  await navigate(page, 'LAB DEVICE');
  await page.getByRole('button', { name: /View$/ }).first().click();
  const drawer = page.getByRole('dialog', { name: 'Instrument details' });
  await drawer.getByRole('button', { name: 'Compatibility review' }).click();
  await expect(page.getByRole('dialog', { name: 'Technical compatibility review' })).toBeVisible();
  await expectAccessible(page);
  await closeWithEscape(page, 2);
});

test('accessibility of the criteria dialogs', async ({ page }) => {
  await openApp(page);
  await switchProfile(page, ADMIN);
  await navigate(page, 'Acceptance Criteria');

  await page.locator('button[aria-label="Approve"]').first().click();
  await expect(page.getByRole('dialog', { name: 'Approve acceptance criterion' })).toBeVisible();
  await expectAccessible(page);
  await closeWithEscape(page);

  await page.locator('button[aria-label="New revision"]').first().click();
  await expect(page.getByRole('dialog', { name: 'New criterion revision' })).toBeVisible();
  await expectAccessible(page);
  await closeWithEscape(page);
});

test('accessibility of the reference equipment form and its date picker', async ({ page }) => {
  await openApp(page);
  await switchProfile(page, MANAGER);
  await navigate(page, 'Reference Equipment');
  await page.getByRole('button', { name: 'Add equipment' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Add reference equipment' });
  await expect(dialog).toBeVisible();
  await expectAccessible(page);

  const date = dialog.getByLabel('Calibration date');
  await date.click();
  await date.fill('2026-12-04');
  await date.press('Enter');
  await date.click();
  await expect(page.locator('.ant-picker-dropdown:not(.ant-picker-dropdown-hidden)')).toBeVisible();
  await expectAccessible(page);
  await closeWithEscape(page, 2);
});

test('accessibility of the profile form', async ({ page }) => {
  await openApp(page, '/settings');
  await switchProfile(page, ADMIN);
  await page.getByRole('tab', { name: 'Users & roles' }).click();
  await page.getByRole('button', { name: 'Add profile' }).click();
  await expect(page.getByRole('dialog', { name: 'Add local profile' })).toBeVisible();
  await expectAccessible(page);
  await closeWithEscape(page);
});

test('the reduced-motion setting removes transitions and animations', async ({ page }) => {
  await openApp(page, '/lab-device');
  const durations = () =>
    page.evaluate(() => {
      const elements = [
        document.body,
        ...Array.from(document.querySelectorAll('button, a, .ant-menu-item, .ant-card')),
      ];
      const longest = (value: string): number =>
        Math.max(...value.split(',').map((part) => Number.parseFloat(part) || 0));
      return elements.map((element) => {
        const style = getComputedStyle(element);
        return Math.max(longest(style.transitionDuration), longest(style.animationDuration));
      });
    });

  // Without the setting the interface animates: at least one element takes its time.
  const animated = await durations();
  expect(Math.max(...animated)).toBeGreaterThan(0.05);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  const reduced = await durations();
  // 0.01 ms is the value of the stylesheet: long enough for an animation event, short
  // enough to be imperceptible.
  expect(Math.max(...reduced)).toBeLessThanOrEqual(0.00002);
});

/* On a phone the navigation is a drawer and the tab bars show a "more" button. */
test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  const PHONE_ROUTES: [name: string, path: string][] = [
    ['the dashboard', '/'],
    ['the approval center', '/approval-center'],
    ['the settings', '/settings'],
  ];

  for (const [name, path] of PHONE_ROUTES) {
    test(`accessibility of ${name} on a phone`, async ({ page }) => {
      await openApp(page, path);
      await expectAccessible(page);
    });
  }

  test('accessibility of the navigation drawer', async ({ page }) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Toggle navigation' }).click();
    await expect(page.getByRole('navigation', { name: 'Primary navigation' })).toBeVisible();
    await expectAccessible(page);
  });
});
