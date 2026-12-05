import { configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { STORAGE_KEYS } from '@/core/config/app';
import { db } from '@/core/db/database';
import { MANAGER_ID, resetDatabase } from '@/test/database';
import { createApprovedSession, createCalculatedSession } from '@/test/session';

/**
 * Interface tests of Calibration Reports, mounted inside the complete application
 * against the real database.
 *
 * One approved calibration (official PASS) and one calculated calibration that has
 * not been approved are prepared with the services. The PDF renderer and the file
 * download are replaced: a test runner has no drawing surface.
 */

const mocks = vi.hoisted(() => ({
  downloadBlob: vi.fn(() => true),
  downloadText: vi.fn(() => true),
  readFileText: vi.fn(),
  renderSheetsToPdf: vi.fn(),
}));

vi.mock('@/core/utils/download', () => ({
  downloadBlob: mocks.downloadBlob,
  downloadText: mocks.downloadText,
  readFileText: mocks.readFileText,
}));

vi.mock('./pdfExport', () => ({
  renderSheetsToPdf: mocks.renderSheetsToPdf,
}));

configure({ asyncUtilTimeout: 15_000 });

let approvedId = '';
let approvedCalibrationId = '';
let calculatedId = '';
let calculatedCalibrationId = '';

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

async function generatedEvents(): Promise<Record<string, unknown>[]> {
  const events = await db.audit_events.where('sessionId').equals(approvedId).toArray();
  return events
    .filter((event) => event.action === 'GENERATE_REPORT')
    .map((event) => event.newValue as Record<string, unknown>);
}

describe('calibration reports workspace', () => {
  beforeAll(async () => {
    await resetDatabase();
    const approved = await createApprovedSession();
    approvedId = approved.sessionId;
    approvedCalibrationId = (await db.calibration_sessions.get(approvedId))?.calibrationId ?? '';
    const calculated = await createCalculatedSession();
    calculatedId = calculated.sessionId;
    calculatedCalibrationId =
      (await db.calibration_sessions.get(calculatedId))?.calibrationId ?? '';
  });

  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem(STORAGE_KEYS.activeUserId, MANAGER_ID);
    mocks.downloadBlob.mockClear();
    mocks.downloadText.mockClear();
    mocks.renderSheetsToPdf.mockReset();
    mocks.renderSheetsToPdf.mockResolvedValue(new Blob(['%PDF-1.4'], { type: 'application/pdf' }));
  });

  it('renders the certificate of the approved calibration with the three actions', async () => {
    await renderAt(`#/calibration-reports?session=${approvedId}&kind=CERTIFICATE`);

    await waitFor(() => expect(screen.getByText('PREVIEW PDF')).toBeInTheDocument());
    await waitFor(() => expect(buttonByText('DOWNLOAD PDF')).toBeEnabled());
    expect(buttonByText('PRINT CERTIFICATE')).toBeEnabled();
    expect(screen.getAllByText(`CERT-${approvedCalibrationId}`).length).toBeGreaterThan(0);

    // The sheets are laid out on screen and a copy is kept for printing.
    const viewport = document.querySelector<HTMLElement>('.rpt-viewport');
    expect(viewport).not.toBeNull();
    if (!viewport) return;
    expect(within(viewport).getAllByText('CALIBRATION CERTIFICATE').length).toBeGreaterThan(0);
    expect(viewport.querySelectorAll('.rpt-page').length).toBeGreaterThan(0);
    expect(document.querySelector('.rpt-print-root .rpt-page')).not.toBeNull();
    expect(document.body.classList.contains('sbdma-report-print')).toBe(true);

    // The official decision, the nine tests and the signature fields are on the sheets.
    const sheets = viewport.querySelector<HTMLElement>('.rpt-sheets');
    expect(sheets).not.toBeNull();
    if (!sheets) return;
    expect(within(sheets).getByText('Official PASS')).toBeInTheDocument();
    expect(within(sheets).getAllByText(/^HPLC-0\d · /)).toHaveLength(9);
    expect(within(sheets).getByText(/Signature fields/)).toBeInTheDocument();
  }, 60_000);

  it('prints the certificate, records the generation and completes step 11', async () => {
    const print = vi.fn();
    window.print = print;
    const before = (await generatedEvents()).length;
    await renderAt(`#/calibration-reports?session=${approvedId}&kind=CERTIFICATE`);

    await waitFor(() => expect(buttonByText('PRINT CERTIFICATE')).toBeEnabled());
    await userEvent.click(buttonByText('PRINT CERTIFICATE'));

    await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    await waitFor(async () => {
      const events = await generatedEvents();
      expect(events).toHaveLength(before + 1);
      expect(events.filter((event) => event.format === 'PRINT')).toEqual([
        expect.objectContaining({
          kind: 'CERTIFICATE',
          format: 'PRINT',
          documentNumber: `CERT-${approvedCalibrationId}`,
          sessionRevision: 1,
        }),
      ]);
    });
    const session = await db.calibration_sessions.get(approvedId);
    expect(session?.workflow.find((state) => state.step === 11)?.status).toBe('COMPLETE');
    expect(mocks.renderSheetsToPdf).not.toHaveBeenCalled();
  }, 60_000);

  it('downloads the PDF and records the generation', async () => {
    const before = (await generatedEvents()).length;
    await renderAt(`#/calibration-reports?session=${approvedId}&kind=CERTIFICATE`);

    await waitFor(() => expect(buttonByText('DOWNLOAD PDF')).toBeEnabled());
    await userEvent.click(buttonByText('DOWNLOAD PDF'));

    await waitFor(() => expect(mocks.downloadBlob).toHaveBeenCalledTimes(1));
    const [fileName, blob] = mocks.downloadBlob.mock.calls[0] as unknown as [string, Blob];
    expect(fileName).toBe(`CERT-${approvedCalibrationId}.pdf`);
    expect(blob.type).toBe('application/pdf');

    await waitFor(async () => {
      const events = await generatedEvents();
      expect(events).toHaveLength(before + 1);
      expect(events.filter((event) => event.format === 'PDF')).toEqual([
        expect.objectContaining({
          kind: 'CERTIFICATE',
          documentNumber: `CERT-${approvedCalibrationId}`,
        }),
      ]);
    });
  }, 60_000);

  it('exports the raw readings of the calibration as CSV', async () => {
    await renderAt(`#/calibration-reports?session=${approvedId}&kind=CERTIFICATE`);

    await waitFor(() => expect(buttonByText('Raw readings (CSV)')).toBeEnabled());
    await userEvent.click(buttonByText('Raw readings (CSV)'));

    await waitFor(() => expect(mocks.downloadText).toHaveBeenCalledTimes(1));
    const [fileName, content, mimeType] = mocks.downloadText.mock.calls[0] as unknown as [
      string,
      string,
      string,
    ];
    expect(fileName).toBe(`${approvedCalibrationId}-raw-readings.csv`);
    expect(mimeType).toBe('text/csv;charset=utf-8');
    expect(content.startsWith('\uFEFFcalibrationId,testCode,rowKey,sequence')).toBe(true);
    expect(content).toContain('HPLC-01');
  }, 60_000);

  it('offers a report but no certificate for a calculated calibration', async () => {
    await renderAt('#/calibration-reports');

    await waitFor(() => expect(screen.getByText(calculatedCalibrationId)).toBeInTheDocument());
    const row = screen.getByText(calculatedCalibrationId).closest('tr');
    expect(row).not.toBeNull();
    if (!row) return;
    expect(buttonByText('Certificate', row)).toBeDisabled();
    expect(screen.getByText('Not available')).toBeInTheDocument();

    await userEvent.click(buttonByText('Report', row));

    await waitFor(() =>
      expect(screen.getAllByText(`RPT-${calculatedCalibrationId}`).length).toBeGreaterThan(0),
    );
    await waitFor(() => expect(buttonByText('PRINT REPORT')).toBeEnabled());
    expect(screen.queryByText('PRINT CERTIFICATE')).not.toBeInTheDocument();
    const viewport = document.querySelector<HTMLElement>('.rpt-viewport');
    expect(viewport).not.toBeNull();
    if (!viewport) return;
    const sheets = viewport.querySelector<HTMLElement>('.rpt-sheets');
    expect(sheets).not.toBeNull();
    if (!sheets) return;
    expect(within(sheets).getAllByText('CALIBRATION REPORT').length).toBeGreaterThan(0);
    expect(
      within(sheets).getByText(
        'The result is provisional: it has not been approved and is not an official calibration decision.',
      ),
    ).toBeInTheDocument();
  }, 60_000);

  it('refuses a certificate for a calibration without an official decision', async () => {
    await renderAt(`#/calibration-reports?session=${calculatedId}&kind=CERTIFICATE`);

    await waitFor(() =>
      expect(
        screen.getByText(
          'A certificate can only be issued for an approved calibration with an official decision.',
        ),
      ).toBeInTheDocument(),
    );
    expect(screen.queryByText('DOWNLOAD PDF')).not.toBeInTheDocument();
    expect(document.querySelector('.rpt-viewport')).toBeNull();
  }, 60_000);
});
