import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests (master prompt, section 31).
 *
 * The tests run against the production build served by `vite preview`, because the
 * offline behaviour they verify (service worker, precache) only exists in that build.
 *
 *   npm run test:e2e              builds, serves and runs every test
 *   npm run test:e2e -- --grep …  runs a subset
 *
 * Temporary files (downloads, traces, screenshots of failed runs) are written
 * outside the repository; set PLAYWRIGHT_OUTPUT_DIR to change the location.
 */

const PORT = Number(process.env.E2E_PORT ?? 4173);
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  /* One worker: the tests share one machine and the certificate export is memory hungry. */
  workers: 1,
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  /* The certificate is rasterized page by page before it is downloaded. */
  timeout: 30 * 60 * 1000,
  expect: { timeout: 20_000 },
  reporter: [['list']],
  outputDir: process.env.PLAYWRIGHT_OUTPUT_DIR ?? '/tmp/sbdma-playwright-results',
  use: {
    baseURL,
    /* The screencast of a long run needs hundreds of megabytes; keep only the DOM
       snapshots and the network log. Use `--trace on` for a full trace. */
    trace: { mode: 'retain-on-failure', screenshots: false },
    screenshot: 'only-on-failure',
    video: 'off',
    locale: 'en-US',
    timezoneId: 'Asia/Aden',
    acceptDownloads: true,
    viewport: { width: 1440, height: 900 },
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: {
    command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
