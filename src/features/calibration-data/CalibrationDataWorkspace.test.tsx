import { configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { App } from '@/app/App';
import { STORAGE_KEYS } from '@/core/config/app';
import { db } from '@/core/db/database';
import { dataEntryService } from '@/domain/calibration/dataEntryService';
import { resultsRepository } from '@/domain/calibration/resultsRepository';
import { sessionsRepository } from '@/domain/calibration/sessionsRepository';
import { TEST_CODES } from '@/domain/calibration/testDefinitions';
import { ENGINEER_ID, MANAGER_ID, actorFor, resetDatabase } from '@/test/database';
import { validSessionData } from '@/test/hplcData';
import { createSessionAtStep4 } from '@/test/session';

/**
 * Interface tests of the data-entry and calculation workspace, mounted inside the
 * complete application against the real database.
 *
 * The database is reset once for the file: resetting it between tests would close it
 * while live queries of the previous render are still settling.
 */

configure({ asyncUtilTimeout: 15_000 });

async function renderSession(sessionId: string): Promise<void> {
  window.location.hash = `#/calibration-records/${sessionId}`;
  render(<App />);
  await waitFor(
    () => {
      expect(screen.getByTestId('official-header')).toBeInTheDocument();
      expect(screen.queryByText(/Opening the local database/)).not.toBeInTheDocument();
    },
    { timeout: 10_000 },
  );
  await waitFor(() => expect(screen.getByText('Calculation progress')).toBeInTheDocument());
}

/** The button whose label contains `label` (text queries: role queries are slow in jsdom). */
function buttonByText(label: string, container: HTMLElement = document.body): HTMLButtonElement {
  const button = within(container)
    .getAllByText(label)
    .map((node) => node.closest('button'))
    .find((candidate): candidate is HTMLButtonElement => candidate !== null);
  if (!button) throw new Error(`No button labelled "${label}"`);
  return button;
}

async function enterAllData(sessionId: string): Promise<void> {
  const engineer = await actorFor(ENGINEER_ID);
  const data = validSessionData();
  for (const code of TEST_CODES) {
    await dataEntryService.saveTestData(sessionId, code, data[code], engineer);
  }
}

describe('calibration data workspace', () => {
  beforeAll(async () => {
    await resetDatabase();
  });

  afterAll(() => {
    db.close();
  });

  beforeEach(() => {
    window.localStorage.clear();
  });

  it('enters raw readings through the form and stores them without rounding', async () => {
    window.localStorage.setItem(STORAGE_KEYS.activeUserId, ENGINEER_ID);
    const { session } = await createSessionAtStep4();
    await renderSession(session.id);
    const user = userEvent.setup();

    expect(screen.getByText('0 of 9 tests calculated')).toBeInTheDocument();
    expect(
      screen.getByText('Select a test to open its data-entry form and results'),
    ).toBeInTheDocument();

    await user.click(buttonByText('HPLC-08'));
    await waitFor(() =>
      expect(screen.getByLabelText('High-concentration caffeine · Peak area')).toBeInTheDocument(),
    );

    // The measured values are typed with all digits the operator recorded.
    await user.type(
      screen.getByLabelText('High-concentration caffeine · Peak area'),
      '2500000.123',
    );
    await user.type(
      screen.getByLabelText('High-concentration caffeine · Chromatogram ID'),
      'CH-08-1',
    );
    await user.type(screen.getByLabelText('Water blank immediately after · Peak area'), '120.5');
    await user.type(
      screen.getByLabelText('Water blank immediately after · Chromatogram ID'),
      'CH-08-2',
    );
    await user.click(screen.getByLabelText(/The water blank was injected immediately after/));
    await user.click(
      screen.getByLabelText(/The integration method does not suppress a small peak as noise/),
    );

    // The live preview applies the formula to the entered values.
    expect(screen.getByText('0.00482')).toBeInTheDocument();

    await waitFor(() => expect(buttonByText('Save data')).toBeEnabled());
    await user.click(buttonByText('Save data'));
    await waitFor(() => expect(screen.getByText('Raw data saved')).toBeInTheDocument());

    const tests = await sessionsRepository.listTests(session.id);
    const carryover = tests.find((test) => test.testCode === 'HPLC-08');
    expect(carryover).toBeDefined();
    const readings = carryover ? await resultsRepository.listReadings(carryover.id) : [];
    expect(readings.map((reading) => reading.values.peakArea)).toEqual([2500000.123, 120.5]);
    expect(readings.map((reading) => reading.values.chromatogramId)).toEqual([
      'CH-08-1',
      'CH-08-2',
    ]);
    expect(readings.every((reading) => reading.revision === 1)).toBe(true);
    expect(carryover?.status).toBe('IN_PROGRESS');
  }, 60_000);

  it('runs the calculation and shows a provisional result with its reasons', async () => {
    window.localStorage.setItem(STORAGE_KEYS.activeUserId, ENGINEER_ID);
    const { session } = await createSessionAtStep4();
    await enterAllData(session.id);
    await renderSession(session.id);
    const user = userEvent.setup();

    await user.click(buttonByText('Run calculation'));

    await waitFor(() => expect(screen.getByText('9 of 9 tests calculated')).toBeInTheDocument());
    expect(screen.getByText('Calculation run completed')).toBeInTheDocument();

    // Provisional: the mandatory criteria are not approved and the compatibility is
    // not verified, so no overall PASS can be issued.
    expect(screen.getAllByText('Pending review').length).toBeGreaterThan(0);
    expect(screen.queryByText('Pass')).not.toBeInTheDocument();
    expect(
      screen.getByText(/Mandatory acceptance criteria are not approved for:/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'The compatibility of the instrument with the calibration method is not verified.',
      ),
    ).toBeInTheDocument();

    const stored = await sessionsRepository.getById(session.id);
    expect(stored?.status).toBe('CALCULATED');
    expect(stored?.overallStatus).toBe('PENDING_REVIEW');
    expect(stored?.officialDecision).toBe('PROVISIONAL');

    // The results of the selected test come from the stored calculation.
    await user.click(buttonByText('HPLC-08'));
    await waitFor(() => expect(screen.getByText(/CARRYOVER_PCT/)).toBeInTheDocument());
    expect(screen.getByText('0.0048 %')).toBeInTheDocument();
    // The criterion code appears in the result row and in the pending-criteria notice.
    expect(screen.getAllByText(/HPLC-08-CARRYOVER/).length).toBeGreaterThan(1);
    expect(screen.getByText('Mandatory criteria are not approved yet')).toBeInTheDocument();

    // The graph of the test is drawn from the stored specification. jsdom has no
    // canvas, so the chart area shows a notice; no data is ever substituted.
    await user.click(screen.getByText('Graphs (1)'));
    await waitFor(() =>
      expect(screen.getByText('The chart cannot be drawn in this environment')).toBeInTheDocument(),
    );
    expect(screen.getByText(/%Carryover = \(blank analyte peak area/)).toBeInTheDocument();
  }, 60_000);

  it('keeps the workspace read-only for a profile without data-entry permission', async () => {
    window.localStorage.setItem(STORAGE_KEYS.activeUserId, MANAGER_ID);
    const { session } = await createSessionAtStep4();
    await renderSession(session.id);

    await waitFor(() =>
      expect(
        screen.getByText('Calibration Department Manager (local profile)'),
      ).toBeInTheDocument(),
    );
    await waitFor(() => expect(buttonByText('Run calculation')).toBeDisabled());

    await userEvent.setup().click(buttonByText('HPLC-01'));
    await waitFor(() => expect(screen.getByText('Results')).toBeInTheDocument());
    expect(screen.queryByText('Save data')).not.toBeInTheDocument();
    expect(screen.getByText('This test has not been calculated yet')).toBeInTheDocument();
  }, 60_000);
});
