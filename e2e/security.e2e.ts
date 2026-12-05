/**
 * Security (master prompt, section 30).
 *
 * The checks that can be made from outside the application:
 *
 * - the production build carries the Content Security Policy, and the policy is
 *   enforced by the browser (an injected inline script and a remote image are blocked);
 * - every page, dialog and language of the application works under the policy, and no
 *   request leaves the workstation — both are also checked after every other
 *   end-to-end test by the fixtures of `helpers/app`;
 * - the production bundle contains no credential;
 * - a file that is not a PDF is refused as an attachment, whatever its name and type.
 */
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from './helpers/app';
import { navigate, openApp, readStore, settle, switchProfile, ADMIN, MANAGER } from './helpers/app';
import { CONTENT_SECURITY_POLICY } from '../src/core/config/contentSecurityPolicy';

/** A PDF document is identified by its first five bytes, not by its name. */
const MINIMAL_PDF = '%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n%%EOF\n';

const PAGES = [
  'Dashboard',
  'LAB DEVICE',
  'Calibration Records',
  'Calibration Reports',
  'Reference Equipment',
  'Approval Center',
  'Acceptance Criteria',
  'Audit History',
  'Backup & Restore',
  'Settings',
];

test('the production build carries the Content Security Policy', async ({ page }) => {
  await openApp(page);

  const content = await page
    .locator('meta[http-equiv="Content-Security-Policy"]')
    .getAttribute('content');
  expect(content).toBe(CONTENT_SECURITY_POLICY);

  const directives = new Map(
    (content ?? '').split(';').map((directive) => {
      const [name, ...values] = directive.trim().split(/\s+/);
      return [name, values];
    }),
  );
  expect(directives.get('default-src')).toEqual(["'self'"]);
  expect(directives.get('script-src')).toEqual(["'self'"]);
  expect(directives.get('object-src')).toEqual(["'none'"]);
  expect(directives.get('base-uri')).toEqual(["'self'"]);
  // No source may point to another origin.
  for (const [name, values] of directives) {
    for (const value of values) {
      expect(value, `directive ${name}`).not.toMatch(/^(https?:)?\/\//);
      expect(value, `directive ${name}`).not.toBe('*');
    }
  }
});

test('the policy blocks an injected inline script and an image of another origin', async ({
  page,
  policy,
  requests,
}) => {
  policy.expected = true;
  requests.allowExternal = true;
  await openApp(page);

  const result = await page.evaluate(async () => {
    const script = document.createElement('script');
    script.textContent = 'window.__injected = true;';
    document.body.appendChild(script);

    const image = new Image();
    image.src = 'https://example.invalid/pixel.png';
    document.body.appendChild(image);

    await new Promise((resolve) => setTimeout(resolve, 500));
    return {
      injected: (window as unknown as { __injected?: boolean }).__injected === true,
      reported: (window as unknown as { __policyViolations?: string[] }).__policyViolations ?? [],
    };
  });

  expect(result.injected).toBe(false);
  expect(result.reported).toEqual(
    expect.arrayContaining([
      expect.stringMatching(/^script-src(-elem)?: inline$/),
      expect.stringMatching(/^img-src(-elem)?: https:\/\/example\.invalid\/pixel\.png$/),
    ]),
  );
});

test('every page, dialog and language works under the policy', async ({ page }) => {
  await openApp(page);
  for (const label of PAGES) {
    await navigate(page, label);
  }

  // Dialogs and the controls that create style elements and data URLs at runtime.
  await navigate(page, 'LAB DEVICE');
  await page.getByRole('button', { name: 'Add instrument' }).first().click();
  const instrument = page.getByRole('dialog', { name: 'Add instrument' });
  await expect(instrument).toBeVisible();
  await settle(page);
  await page.keyboard.press('Escape');
  await expect(instrument).toBeHidden();

  await navigate(page, 'Reference Equipment');
  await switchProfile(page, MANAGER);
  await page.getByRole('button', { name: 'Add equipment' }).first().click();
  const equipment = page.getByRole('dialog', { name: 'Add reference equipment' });
  await expect(equipment).toBeVisible();
  await settle(page);
  await equipment.getByLabel('Calibration date').click();
  await expect(page.locator('.ant-picker-dropdown:not(.ant-picker-dropdown-hidden)')).toBeVisible();
  await settle(page);
  await page.keyboard.press('Escape');
  await expect(equipment.getByLabel('Calibration date')).toHaveValue('');
  await page.keyboard.press('Escape');
  await expect(equipment).toBeHidden();

  await navigate(page, 'Acceptance Criteria');
  await page.getByRole('tab', { name: 'Source documents' }).click();
  await expect(page.getByText('Attach the PDF of each controlled source document.')).toBeVisible();
  await page.getByRole('tab', { name: 'Methods' }).click();

  await navigate(page, 'Settings');
  await switchProfile(page, ADMIN);
  for (const tab of ['Organization', 'Users & roles', 'Storage', 'Offline & cache', 'About']) {
    await page.getByRole('tab', { name: tab }).click();
  }
  await page.getByRole('tab', { name: 'General' }).click();

  // The dark theme and Arabic (right-to-left) load their fonts and styles.
  await page.getByText('Dark', { exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByText('العربية', { exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.getByText('English', { exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('the production bundle contains no credential', () => {
  const dist = path.resolve('dist');
  expect(fs.existsSync(dist), 'the production build must exist').toBe(true);

  const patterns = [
    /gh[pousr]_[A-Za-z0-9]{20,}/,
    /github_pat_[A-Za-z0-9_]{20,}/,
    /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
    /AKIA[0-9A-Z]{16}/,
    /sk-[A-Za-z0-9]{40,}/,
    /xox[baprs]-[A-Za-z0-9-]{20,}/,
  ];
  const files: string[] = [];
  const walk = (directory: string): void => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const full = path.join(directory, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(js|css|html|json|webmanifest)$/.test(entry.name)) files.push(full);
    }
  };
  walk(dist);
  expect(files.length).toBeGreaterThan(5);

  const findings: string[] = [];
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (match) findings.push(`${path.relative(dist, file)}: ${match[0].slice(0, 12)}…`);
    }
  }
  expect(findings).toEqual([]);
});

test('a file that is not a PDF is refused; a PDF is stored with a fixed type and hash', async ({
  page,
}) => {
  await openApp(page, '/acceptance-criteria?tab=documents');
  await switchProfile(page, MANAGER);
  // The first row of the table body is the hidden row that measures the columns.
  const row = page.locator('.ant-table-tbody tr.ant-table-row').first();
  const upload = row.getByRole('button', { name: 'Upload PDF' });

  const [disguised] = await Promise.all([page.waitForEvent('filechooser'), upload.click()]);
  await disguised.setFiles({
    name: 'disguised.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('<html><script>window.__injected = true;</script></html>'),
  });
  await expect(
    page
      .locator('.ant-message-notice')
      .filter({ hasText: 'file: the content is not a PDF document' }),
  ).toBeVisible();
  expect(await readStore(page, 'attachments')).toHaveLength(0);

  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), upload.click()]);
  await chooser.setFiles({
    name: 'reference.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(MINIMAL_PDF),
  });
  await expect(
    page.locator('.ant-message-notice').filter({ hasText: 'File attached: reference.pdf' }),
  ).toBeVisible();

  const [stored] = await readStore<{
    fileName: string;
    mimeType: string;
    sha256: string;
    sizeBytes: number;
  }>(page, 'attachments');
  expect(stored.fileName).toBe('reference.pdf');
  expect(stored.mimeType).toBe('application/pdf');
  expect(stored.sizeBytes).toBe(Buffer.byteLength(MINIMAL_PDF));
  expect(stored.sha256).toMatch(/^[0-9a-f]{64}$/);

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    row.getByRole('button', { name: 'Download' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('reference.pdf');
});
