import { configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { App } from '@/app/App';
import { STORAGE_KEYS } from '@/core/config/app';
import { db } from '@/core/db/database';
import { calibrationEngine } from '@/domain/calibration/calibrationEngine';
import { dataEntryService } from '@/domain/calibration/dataEntryService';
import { sessionsRepository } from '@/domain/calibration/sessionsRepository';
import { TEST_CODES } from '@/domain/calibration/testDefinitions';
import { ENGINEER_ID, MANAGER_ID, actorFor, resetDatabase } from '@/test/database';
import { validSessionData } from '@/test/hplcData';
import { createSessionAtStep4 } from '@/test/session';

/**
 * Interface tests of the review and approval workflow, mounted inside the complete
 * application against the real database.
 *
 * The session is prepared once with the services (nine tests calculated with the
 * seeded criteria, none of which is approved), so the tests start at the submission.
 * The database is not reset between tests: the state of the session carries over.
 */

configure({ asyncUtilTimeout: 15_000 });

let sessionId = '';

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

/** The button whose label contains `label` (text queries: role queries are slow in jsdom). */
function buttonByText(label: string, container: HTMLElement = document.body): HTMLButtonElement {
  const button = within(container)
    .getAllByText(label)
    .map((node) => node.closest('button'))
    .find((candidate): candidate is HTMLButtonElement => candidate !== null);
  if (!button) throw new Error(`No button labelled "${label}"`);
  return button;
}

/** The checkbox whose label contains `label`. */
function checkboxByText(label: string): HTMLInputElement {
  const wrapper = within(document.body)
    .getAllByText(label)
    .map((node) => node.closest('label'))
    .find((candidate): candidate is HTMLLabelElement => candidate !== null);
  const input = wrapper?.querySelector<HTMLInputElement>('input[type="checkbox"]');
  if (!input) throw new Error(`No checkbox labelled "${label}"`);
  return input;
}

describe('review and approval workflow', () => {
  beforeAll(async () => {
    await resetDatabase();
    const engineer = await actorFor(ENGINEER_ID);
    const { session } = await createSessionAtStep4();
    const data = validSessionData();
    for (const code of TEST_CODES) {
      await dataEntryService.saveTestData(session.id, code, data[code], engineer);
    }
    await calibrationEngine.run(session.id, engineer);
    sessionId = session.id;
  });

  afterAll(() => {
    db.close();
  });

  beforeEach(() => {
    window.localStorage.clear();
  });

  it('lets the engineer submit the calculated calibration for review', async () => {
    window.localStorage.setItem(STORAGE_KEYS.activeUserId, ENGINEER_ID);
    await renderAt(`#/calibration-records/${sessionId}`);
    const user = userEvent.setup();

    // Step 9 is the current step after the calculation.
    await waitFor(() => expect(screen.getByText('Raw data archive location')).toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByText('Calibration results dashboard')).toBeInTheDocument(),
    );
    expect(screen.getByText('Approval history')).toBeInTheDocument();

    // Optional fields carry an "(optional)" suffix in their label.
    await user.type(
      screen.getByLabelText('Raw data archive location', { exact: false }),
      'Archive cabinet A · shelf 3',
    );
    await user.type(
      screen.getByLabelText('Graph / chromatogram attachments', { exact: false }),
      'CH-01 … CH-09',
    );
    await user.click(
      checkboxByText('I have reviewed the calculations and the graphs of the nine tests.'),
    );

    const card = screen.getByText('Raw data archive location').closest('.ant-card');
    if (!(card instanceof HTMLElement)) throw new Error('Submission card not found');
    await user.click(buttonByText('Submit for review', card));

    await waitFor(() =>
      expect(
        screen.getByText('The calibration was submitted and is waiting for the technical review.'),
      ).toBeInTheDocument(),
    );
    const stored = await sessionsRepository.getById(sessionId);
    expect(stored?.status).toBe('SUBMITTED');
    expect(stored?.approvalStatus).toBe('PENDING');
    expect(stored?.rawDataArchiveLocation).toBe('Archive cabinet A · shelf 3');
  }, 90_000);

  it('lets the manager review, blocks an official PASS and requests a correction', async () => {
    window.localStorage.setItem(STORAGE_KEYS.activeUserId, MANAGER_ID);
    await renderAt(`#/calibration-records/${sessionId}?step=9`);
    const user = userEvent.setup();

    await waitFor(() => expect(screen.getByText('Reviewed items')).toBeInTheDocument());
    for (const item of [
      'Raw data',
      'Calculations',
      'Graphs',
      'Acceptance criteria',
      'Attachments',
    ]) {
      await user.click(checkboxByText(item));
    }
    await user.type(
      screen.getByLabelText('Overall assessment'),
      'Raw data, calculations and graphs reviewed.',
    );
    await user.click(buttonByText('Complete technical review'));

    await waitFor(() => expect(screen.getByText('Technical review record')).toBeInTheDocument());
    expect((await sessionsRepository.getById(sessionId))?.status).toBe('UNDER_REVIEW');

    // Step 10 — the mandatory criteria are not approved: no official PASS.
    await user.click(screen.getAllByText('10. Manager approval')[0] as HTMLElement);
    await waitFor(() => expect(screen.getByText('Manager decision')).toBeInTheDocument());
    await waitFor(() => expect(buttonByText('Approve')).toBeDisabled());
    expect(
      screen.getByText('An official PASS cannot be issued: the overall result is pending review.'),
    ).toBeInTheDocument();

    await user.click(buttonByText('Request correction'));
    const dialog = await screen.findByRole('dialog');
    await user.type(
      within(dialog).getByLabelText('Reason'),
      'Approve the mandatory criteria and verify the compatibility',
    );
    await user.click(buttonByText('Request correction', dialog));

    await waitFor(() =>
      expect(
        screen.getByText(
          'The correction was requested. The calibration is waiting for the engineer to resubmit it.',
        ),
      ).toBeInTheDocument(),
    );
    const stored = await sessionsRepository.getById(sessionId);
    expect(stored?.status).toBe('CORRECTION_REQUESTED');
    expect(stored?.workflow.find((state) => state.step === 9)?.status).toBe('PENDING');
    expect(
      screen.getAllByText('Approve the mandatory criteria and verify the compatibility').length,
    ).toBeGreaterThan(0);
  }, 90_000);

  it('lists the calibration in the approval center', async () => {
    window.localStorage.setItem(STORAGE_KEYS.activeUserId, MANAGER_ID);
    await renderAt('#/approval-center');
    const user = userEvent.setup();

    await waitFor(() => expect(screen.getByText('Correction requested (1)')).toBeInTheDocument());
    await user.click(screen.getByText('Correction requested (1)'));
    await waitFor(() => expect(screen.getByText(/^CAL-\d{4}-0001$/)).toBeInTheDocument());
    expect(screen.getByText('Pending review')).toBeInTheDocument();
  }, 90_000);
});
