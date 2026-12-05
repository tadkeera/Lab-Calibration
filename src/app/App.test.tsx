import { act, configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { App } from '@/app/App';
import { STORAGE_KEYS } from '@/core/config/app';
import { db } from '@/core/db/database';
import { ADMIN_ID, ENGINEER_ID, MANAGER_ID, resetDatabase } from '@/test/database';

/**
 * Smoke tests: the complete application is mounted against the real database
 * schema and the real seed. They verify that the shell opens the database, renders
 * each delivered page and switches language without a runtime error.
 *
 * The database is reset once for the file: resetting it between tests would close
 * it while live queries of the previous render are still settling.
 */

// The full application renders slowly in jsdom, and a continuous-integration runner is
// several times slower than a workstation: every wait and every test gets a budget that
// is larger than the default five seconds.
configure({ asyncUtilTimeout: 15_000 });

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

/**
 * The button whose label contains `label`.
 *
 * Text queries are used on purpose: accessibility-tree queries (`getByRole`) are
 * extremely slow on this document in jsdom and starve the event loop when polled.
 */
function buttonByText(label: string, container: HTMLElement = document.body): HTMLButtonElement {
  const button = within(container)
    .getAllByText(label)
    .map((node) => node.closest('button'))
    .find((candidate): candidate is HTMLButtonElement => candidate !== null);
  if (!button) throw new Error(`No button labelled "${label}"`);
  return button;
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
  }, 30_000);

  it('renders the acceptance criteria registry with seeded criteria', async () => {
    await renderAt('#/acceptance-criteria');
    await expectPageTitle('Acceptance criteria registry');

    await waitFor(() => {
      expect(screen.getByText('HPLC-01-FLOW-ABS-DEV')).toBeInTheDocument();
      expect(screen.getByText('HPLC-02-LAMP-HOURS')).toBeInTheDocument();
    });
  }, 30_000);

  it('renders the audit history with the seed event', async () => {
    await renderAt('#/audit-history');
    await expectPageTitle('Audit history');

    await waitFor(() => expect(screen.getByText('Configuration seeded')).toBeInTheDocument(), {
      timeout: 10_000,
    });
  }, 30_000);

  it('renders the settings page and its tabs', async () => {
    await renderAt('#/settings');
    await expectPageTitle('Settings');
    expect(screen.getByRole('tab', { name: 'Users & roles' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Storage' })).toBeInTheDocument();
  }, 30_000);

  it('registers the initial instrument and starts a calibration session', async () => {
    window.localStorage.setItem(STORAGE_KEYS.activeUserId, ENGINEER_ID);
    const user = userEvent.setup();
    await renderAt('#/lab-device');
    await expectPageTitle('LAB DEVICE');

    await waitFor(() => expect(screen.getByText('No instrument registered')).toBeInTheDocument());
    // The action becomes available once the active profile and its permissions are resolved.
    await waitFor(() => expect(buttonByText('Add instrument')).toBeEnabled());
    await user.click(buttonByText('Add instrument'));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText('Name')).toHaveValue('HPLC');
    expect(within(dialog).getByLabelText('Manufacturer')).toHaveValue('PerkinElmer');
    expect(within(dialog).getByLabelText(/^Model/)).toHaveValue('');
    expect(within(dialog).getByLabelText(/^Serial number/)).toHaveValue('');
    expect(within(dialog).getByLabelText(/^Instrument ID/)).toHaveValue('');
    await user.type(within(dialog).getByLabelText(/^SOP number/), 'SOP-HPLC-01');
    await user.click(buttonByText('Save', dialog));

    await waitFor(() => expect(screen.getByText('PerkinElmer')).toBeInTheDocument());
    expect(screen.getAllByText('Review required').length).toBeGreaterThan(0);
    expect(screen.getByText('Not calibrated')).toBeInTheDocument();
    // Serial number and instrument ID are still empty.
    expect(screen.getAllByText('Not entered')).toHaveLength(2);

    await waitFor(() => expect(buttonByText('Start Calibration')).toBeEnabled());
    await user.click(buttonByText('Start Calibration'));
    await waitFor(() => expect(screen.getByText(/^CAL-\d{4}-0001$/)).toBeInTheDocument());
    expect(screen.getByText(/No thermometer is selected/)).toBeInTheDocument();

    // Step 1 — instrument verification.
    await user.click(buttonByText('Confirm instrument verification'));
    // Step 2 — environmental verification.
    await waitFor(() => expect(screen.getByLabelText('Temperature (°C)')).toBeInTheDocument());
    await user.type(screen.getByLabelText('Temperature (°C)'), '22.4');
    await user.type(screen.getByLabelText('Relative humidity (%)'), '48');
    await user.click(buttonByText('Confirm environmental verification'));

    // Step 3 — test selection with frozen criteria.
    await waitFor(() => expect(screen.getByText('Confirm test selection')).toBeInTheDocument());
    await user.click(buttonByText('Confirm test selection'));

    // Steps 4 to 8 are delivered by the data-entry and calculation workspace.
    await waitFor(() => expect(screen.getByText('0 of 9 tests calculated')).toBeInTheDocument());
    expect(buttonByText('Run calculation')).toBeInTheDocument();
    for (const code of ['HPLC-01', 'HPLC-05', 'HPLC-09']) {
      expect(screen.getAllByText(code).length).toBeGreaterThan(0);
    }

    // Step 9 is the technical review: before the calculation it only explains what
    // is missing, and the results dashboard lists the nine tests.
    await user.click(screen.getByText('9. Technical review'));
    await waitFor(() =>
      expect(
        screen.getByText('The calibration must be calculated before it can be submitted.'),
      ).toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(screen.getByText('Calibration results dashboard')).toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(screen.getAllByText('This test has not been calculated.')).toHaveLength(9),
    );

    // Step 11 issues the certificate from the approved record. This session is not
    // calculated yet, so neither the certificate nor the report can be opened.
    await user.click(screen.getByText('11. Certificate generation'));
    await waitFor(() =>
      expect(
        screen.getByText(
          'A certificate is issued from the approved, locked calibration record. Issuing the first certificate completes this step.',
        ),
      ).toBeInTheDocument(),
    );
    expect(buttonByText('Open the certificate')).toBeDisabled();
    expect(buttonByText('Open the report')).toBeDisabled();
  }, 60_000);

  it('lists the calibration session in the records registry', async () => {
    await renderAt('#/calibration-records');
    await expectPageTitle('Calibration Records');

    await waitFor(() => expect(screen.getByText(/^CAL-\d{4}-0001$/)).toBeInTheDocument());
    expect(screen.getByText('3 / 11')).toBeInTheDocument();
    expect(screen.getByText('Not submitted')).toBeInTheDocument();
  }, 60_000);

  it('keeps reference equipment read-only for the engineer profile', async () => {
    window.localStorage.setItem(STORAGE_KEYS.activeUserId, ENGINEER_ID);
    await renderAt('#/reference-equipment');
    await expectPageTitle('Reference Equipment');

    // The control is disabled while the profile is still being resolved, so the check
    // is only meaningful after the toolbar shows the active profile and the actor
    // context has settled.
    await waitFor(() =>
      expect(screen.getByText('Calibration Engineer (local profile)')).toBeInTheDocument(),
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 500));
    });
    expect(buttonByText('Add equipment')).toBeDisabled();
  }, 60_000);

  it('registers reference equipment with the manager profile', async () => {
    window.localStorage.setItem(STORAGE_KEYS.activeUserId, MANAGER_ID);
    const user = userEvent.setup();
    await renderAt('#/reference-equipment');
    await expectPageTitle('Reference Equipment');

    await waitFor(() =>
      expect(screen.getByText('No reference equipment registered.')).toBeInTheDocument(),
    );
    await waitFor(() => expect(buttonByText('Add equipment')).toBeEnabled());
    await user.click(buttonByText('Add equipment'));

    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Name'), 'Reference thermometer PT100');
    await user.type(within(dialog).getByLabelText('Certificate number'), 'CERT-2026-01');
    await user.click(buttonByText('Save', dialog));

    await waitFor(() =>
      expect(screen.getByText('Reference thermometer PT100')).toBeInTheDocument(),
    );
    expect(screen.getByText('CERT-2026-01')).toBeInTheDocument();
    expect(screen.getByText('Valid')).toBeInTheDocument();
  }, 60_000);

  it('renders the approval center with its queues', async () => {
    await renderAt('#/approval-center');
    await expectPageTitle('Approval Center');

    await waitFor(() => expect(screen.getByText('Awaiting review (0)')).toBeInTheDocument());
    expect(screen.getByText('Under review (0)')).toBeInTheDocument();
    expect(screen.getByText('Correction requested (0)')).toBeInTheDocument();
    expect(screen.getByText('Decided (0)')).toBeInTheDocument();
    // Only the active tab is mounted; its queue is empty.
    expect(screen.getByText('No calibration in this state.')).toBeInTheDocument();
  }, 30_000);

  it('renders the calibration reports registry', async () => {
    await renderAt('#/calibration-reports');
    await expectPageTitle('Calibration Reports');

    await waitFor(() =>
      expect(
        screen.getByText(
          'A certificate is issued only for an approved calibration that carries an official decision. A provisional result never produces a certificate.',
        ),
      ).toBeInTheDocument(),
    );
    // The session created earlier in this file has not been calculated.
    expect(screen.getByText('No calibration has been calculated yet.')).toBeInTheDocument();
  }, 30_000);

  it('renders the backup and restore page with its safety notice', async () => {
    window.localStorage.setItem(STORAGE_KEYS.activeUserId, ADMIN_ID);
    await renderAt('#/backup-restore');
    await expectPageTitle('Backup & Restore');

    await waitFor(() =>
      expect(
        screen.getByText(/Clearing the browser storage \(site data\) deletes the local database/),
      ).toBeInTheDocument(),
    );
    await waitFor(() => expect(buttonByText('Export backup')).toBeEnabled());
    expect(
      screen.getByText('No backup has been exported from this workstation yet.'),
    ).toBeInTheDocument();
  }, 30_000);

  it('shows the not-found screen for an unknown route', async () => {
    await renderAt('#/does-not-exist');
    await waitFor(() => expect(screen.getByText('Page not found')).toBeInTheDocument(), {
      timeout: 10_000,
    });
  }, 30_000);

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
  }, 30_000);
});
