/**
 * Helpers shared by the end-to-end tests.
 *
 * They drive the application the way an operator does: by its visible controls.
 * The only direct access to the browser storage is `readStore`, which is used to
 * verify what was actually persisted in IndexedDB.
 */
import { expect, test as base, type Locator, type Page } from '@playwright/test';
import type { FieldValue, TestCode, TestDataset } from '../data/hplc';

export { expect };

/** What a test knows about the Content Security Policy of the pages it opened. */
export interface PolicyState {
  /** Every violation the browser reported, in every page of the test. */
  violations: string[];
  /** Set to `true` by a test that provokes violations on purpose. */
  expected: boolean;
}

/**
 * The `test` every end-to-end file uses.
 *
 * Two properties are checked after each test, whatever the test itself asserts:
 *
 * - **Content Security Policy.** The production build carries a policy. Every
 *   violation the browser reports — in the console or through the
 *   `securitypolicyviolation` event, in any page of the test — fails the test,
 *   unless the test announced them with `policy.expected = true`.
 * - **No request leaves the workstation.** The application is offline-first and has
 *   no backend: every request must go to the origin of the application or to a
 *   `data:` or `blob:` URL created in the page.
 */
/** Every request the pages of a test made. */
export interface RequestLog {
  urls: string[];
  /** Set to `true` by a test that provokes a request to another origin on purpose. */
  allowExternal: boolean;
}

export const test = base.extend<{ policy: PolicyState; requests: RequestLog }>({
  policy: [
    async ({ context }, use) => {
      const state: PolicyState = { violations: [], expected: false };
      await context.addInitScript(() => {
        const reported: string[] = [];
        (window as unknown as { __policyViolations?: string[] }).__policyViolations = reported;
        document.addEventListener('securitypolicyviolation', (event) => {
          reported.push(`${event.violatedDirective}: ${event.blockedURI || 'inline'}`);
        });
      });
      const watch = (page: Page): void => {
        page.on('console', (message) => {
          if (/Content Security Policy/i.test(message.text())) {
            state.violations.push(message.text());
          }
        });
      };
      for (const page of context.pages()) watch(page);
      context.on('page', watch);

      await use(state);

      for (const page of context.pages()) {
        if (page.isClosed()) continue;
        const reported = await page
          .evaluate(
            () => (window as unknown as { __policyViolations?: string[] }).__policyViolations ?? [],
          )
          .catch(() => [] as string[]);
        state.violations.push(...reported);
      }
      if (!state.expected) {
        expect(state.violations, 'Content Security Policy violations').toEqual([]);
      }
    },
    { auto: true },
  ],

  requests: [
    async ({ context, baseURL }, use) => {
      const log: RequestLog = { urls: [], allowExternal: false };
      const watch = (page: Page): void => {
        page.on('request', (request) => log.urls.push(request.url()));
      };
      for (const page of context.pages()) watch(page);
      context.on('page', watch);

      await use(log);

      if (log.allowExternal) return;
      const origin = new URL(baseURL ?? 'http://localhost').origin;
      const external = log.urls.filter((url) => {
        if (url.startsWith('data:') || url.startsWith('blob:') || url === 'about:blank') {
          return false;
        }
        return !url.startsWith(origin);
      });
      expect(external, 'requests to another origin').toEqual([]);
    },
    { auto: true },
  ],
});

export const DB_NAME = 'SBDMA-LabCalibration';

export const ENGINEER = 'Calibration Engineer (local profile)';
export const MANAGER = 'Calibration Department Manager (local profile)';
export const ADMIN = 'System Administrator (local profile)';

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Waits for the opening animations of dialogs and drawers to finish, so that the
 * colours are final and the component has moved the keyboard focus into the dialog
 * before a key is pressed. A running spinner ends the wait after two seconds.
 *
 * An animation can start one frame after its element appears, so one empty sample is
 * not enough: the wait ends after two consecutive frames without a running animation.
 */
export async function settle(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const deadline = performance.now() + 2000;
    const running = (): Animation[] =>
      document.getAnimations().filter((animation) => animation.playState === 'running');
    const frame = (): Promise<void> =>
      new Promise((resolve) => requestAnimationFrame(() => resolve()));
    let quietFrames = 0;
    while (performance.now() < deadline && quietFrames < 2) {
      const animations = running();
      if (animations.length === 0) {
        quietFrames += 1;
        await frame();
        continue;
      }
      quietFrames = 0;
      await Promise.race([
        Promise.all(animations.map((animation) => animation.finished.catch(() => undefined))),
        new Promise((resolve) => setTimeout(resolve, 400)),
      ]);
    }
  });
}

/** Opens the application at a route (hash routing) and waits until it is ready. */
export async function openApp(page: Page, path = '/', profile = ENGINEER): Promise<void> {
  await page.goto(`/#${path}`);
  await expect(page.getByTestId('official-header')).toBeVisible();
  // The frame is rendered only after the database has been opened and seeded.
  await expect(page.getByRole('button', { name: 'Active profile' })).toContainText(profile);
}

/** Uses the primary navigation menu. */
export async function navigate(page: Page, label: string): Promise<void> {
  const toggle = page.getByRole('button', { name: 'Toggle navigation' });
  if ((await toggle.getAttribute('aria-expanded')) === 'false') {
    // Below 992 px the menu is shown in a drawer that may still be closing.
    await toggle.click();
  }
  // The accessible name of an item starts with the name of its icon.
  await page
    .getByRole('navigation', { name: 'Primary navigation' })
    .getByRole('menuitem', { name: label })
    .click();
}

/** Switches the active local profile through the toolbar menu. */
export async function switchProfile(page: Page, name: string): Promise<void> {
  const button = page.getByRole('button', { name: 'Active profile' });
  await button.click();
  await page.getByRole('menuitem', { name: new RegExp(escapeRegExp(name)) }).click();
  await expect(button).toContainText(name);
}

/** Runs an action and waits for the confirmation message that the action shows. */
export async function expectMessage(
  page: Page,
  text: string,
  action: () => Promise<unknown>,
): Promise<void> {
  const notices = page.locator('.ant-message-notice').filter({ hasText: text });
  // A message of an earlier action may still be visible; it fades out after three seconds.
  await expect(notices).toHaveCount(0);
  await action();
  await expect(notices).toHaveCount(1);
}

export interface StartedSession {
  /** Route of the session, for example `/calibration-records/<id>`. */
  sessionPath: string;
  calibrationId: string;
}

/**
 * Registers an instrument, starts its calibration and confirms the first three steps,
 * so that the session is ready for data entry.
 */
export async function startSession(
  page: Page,
  serialNumber = 'PE-2026-0100',
): Promise<StartedSession> {
  await navigate(page, 'LAB DEVICE');
  await expect(page.getByRole('heading', { name: 'LAB DEVICE' })).toBeVisible();
  await page.getByRole('button', { name: 'Add instrument' }).first().click();
  const form = page.getByRole('dialog', { name: 'Add instrument' });
  await form.getByLabel('Model').fill('Series 200');
  await form.getByLabel('Serial number').fill(serialNumber);
  await form.getByLabel('Instrument ID').fill('HPLC-01');
  await form.getByLabel('SOP number').fill('SOP-HPLC-01');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form).toBeHidden();

  await page.getByRole('button', { name: 'Start Calibration' }).click();
  await expect(page).toHaveURL(/#\/calibration-records\/[0-9a-f-]+$/);
  const sessionPath = new URL(page.url()).hash.slice(1);
  // The previous page stays visible until the route of the session is loaded.
  const heading = page.getByRole('heading', { level: 1, name: /^CAL-\d{4}-\d{4}$/ });
  await expect(heading).toBeVisible();
  const calibrationId = (await heading.textContent())?.trim() ?? '';

  await page.getByRole('button', { name: 'Confirm instrument verification' }).click();
  await setField(page, 'Temperature (°C)', '22.4');
  await setField(page, 'Relative humidity (%)', '48');
  await page.getByRole('button', { name: 'Confirm environmental verification' }).click();
  await page.getByRole('button', { name: 'Confirm test selection' }).click();
  await expect(page.getByText('Calculation progress')).toBeVisible();
  return { sessionPath, calibrationId };
}

/** The control of a labelled form field. */
export function field(page: Page, label: string): Locator {
  return page.getByLabel(label);
}

/** Sets the value of one labelled form field. */
export async function setField(page: Page, label: string, value: FieldValue): Promise<void> {
  const control = field(page, label);
  if (typeof value === 'boolean') {
    if (value) await control.check();
    else await control.uncheck();
    return;
  }
  if (typeof value === 'object') {
    if ('date' in value) {
      await control.fill(value.date);
      await control.press('Enter');
      return;
    }
    await control.click();
    // The visible option carries the label in its title attribute; the elements with
    // role "option" are the zero-size list that the component renders for screen readers.
    await page
      .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')
      .getByTitle(value.option, { exact: true })
      .click();
    return;
  }
  await control.fill(String(value));
}

/** Fills the inputs and the raw-reading table of one test, without saving. */
export async function fillTest(page: Page, dataset: TestDataset): Promise<void> {
  for (const [label, value] of Object.entries(dataset.fields)) {
    await setField(page, label, value);
  }
  for (const [rowLabel, cells] of Object.entries(dataset.cells)) {
    for (const [columnLabel, value] of Object.entries(cells)) {
      await page.getByLabel(`${rowLabel} · ${columnLabel}`).fill(String(value));
    }
  }
}

/** Opens one test of the data-entry workspace. */
export async function selectTest(page: Page, code: TestCode): Promise<void> {
  await page.getByRole('listitem').filter({ hasText: code }).click();
}

/** Every record of one IndexedDB store, read through the native API. */
export async function readStore<T = Record<string, unknown>>(
  page: Page,
  storeName: string,
): Promise<T[]> {
  return page.evaluate(
    ([databaseName, name]) =>
      new Promise<T[]>((resolve, reject) => {
        const request = indexedDB.open(databaseName as string);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const database = request.result;
          const transaction = database.transaction(name as string, 'readonly');
          const all = transaction.objectStore(name as string).getAll();
          all.onsuccess = () => {
            resolve(all.result as T[]);
            database.close();
          };
          all.onerror = () => reject(all.error);
        };
      }),
    [DB_NAME, storeName] as const,
  );
}

/** Number of records of a store that satisfy a predicate evaluated in Node. */
export async function countWhere<T extends Record<string, unknown>>(
  page: Page,
  storeName: string,
  predicate: (record: T) => boolean,
): Promise<number> {
  const records = await readStore<T>(page, storeName);
  return records.filter(predicate).length;
}

/** Waits until the service worker controls the page. */
export async function waitForServiceWorker(page: Page): Promise<void> {
  await page.waitForFunction(
    () =>
      navigator.serviceWorker?.controller !== null &&
      navigator.serviceWorker.controller !== undefined,
    undefined,
    { timeout: 60_000 },
  );
}

/** Fails the test when the page logged an uncaught error or a console error. */
export function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console.error: ${message.text()}`);
  });
  return errors;
}
