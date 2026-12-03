import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { App } from '@/app/App';
import { db } from '@/core/db/database';
import { resetDatabase } from '@/test/database';

/**
 * Smoke tests: the complete application is mounted against the real database
 * schema and the real seed. They verify that the shell opens the database, renders
 * each delivered page and switches language without a runtime error.
 *
 * The database is reset once for the file: resetting it between tests would close
 * it while live queries of the previous render are still settling.
 */

async function renderAt(hash: string): Promise<void> {
  window.location.hash = hash;
  render(<App />);
  await waitFor(
    () => {
      expect(screen.getByTestId('official-header')).toBeInTheDocument();
      expect(screen.queryByText(/Opening the local database/)).not.toBeInTheDocument();
    },
    { timeout: 10_000 },
  );
}

async function expectPageTitle(title: string): Promise<void> {
  await waitFor(
    () => expect(screen.getByRole('heading', { level: 1, name: title })).toBeVisible(),
    { timeout: 10_000 },
  );
}

describe('application', () => {
  beforeAll(async () => {
    await resetDatabase();
  });

  afterAll(() => {
    db.close();
  });

  beforeEach(() => {
    window.localStorage.clear();
  });

  it('opens the database and renders the dashboard with live counters', async () => {
    await renderAt('#/');
    await expectPageTitle('Calibration overview');

    await waitFor(() => {
      expect(screen.getByText('Approved criteria')).toBeInTheDocument();
      expect(screen.getByText('Acceptance criteria approved')).toBeInTheDocument();
      expect(screen.getByText('0 of 14 criteria approved · 10 pending')).toBeInTheDocument();
      expect(screen.getByText('0 of 2 documents have an attached file')).toBeInTheDocument();
    });
  });

  it('renders the acceptance criteria registry with seeded criteria', async () => {
    await renderAt('#/acceptance-criteria');
    await expectPageTitle('Acceptance criteria registry');

    await waitFor(() => {
      expect(screen.getByText('HPLC-01-FLOW-ABS-DEV')).toBeInTheDocument();
      expect(screen.getByText('HPLC-02-LAMP-HOURS')).toBeInTheDocument();
    });
  });

  it('renders the audit history with the seed event', async () => {
    await renderAt('#/audit-history');
    await expectPageTitle('Audit history');

    await waitFor(() => expect(screen.getByText('Configuration seeded')).toBeInTheDocument(), {
      timeout: 10_000,
    });
  });

  it('renders the settings page and its tabs', async () => {
    await renderAt('#/settings');
    await expectPageTitle('Settings');
    expect(screen.getByRole('tab', { name: 'Users & roles' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Storage' })).toBeInTheDocument();
  });

  it('shows a planned-module screen for modules of later stages', async () => {
    await renderAt('#/lab-device');
    await expectPageTitle('LAB DEVICE');
    expect(screen.getByText(/scheduled for a later delivery stage/)).toBeInTheDocument();
  });

  it('shows the not-found screen for an unknown route', async () => {
    await renderAt('#/does-not-exist');
    await waitFor(() => expect(screen.getByText('Page not found')).toBeInTheDocument(), {
      timeout: 10_000,
    });
  });

  it('switches to Arabic and applies right-to-left layout', async () => {
    const user = userEvent.setup();
    await renderAt('#/');
    await expectPageTitle('Calibration overview');

    await user.click(screen.getByText('عربي'));

    await waitFor(() => {
      expect(document.documentElement.lang).toBe('ar');
      expect(document.documentElement.dir).toBe('rtl');
      expect(
        screen.getByRole('heading', { level: 1, name: 'نظرة عامة على المعايرة' }),
      ).toBeVisible();
    });

    const arabic = screen.getByTestId('official-header-ar');
    expect(within(arabic).getByText('الجمهورية اليمنية')).toBeInTheDocument();
  });
});
