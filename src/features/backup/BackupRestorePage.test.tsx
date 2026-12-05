import { configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { STORAGE_KEYS } from '@/core/config/app';
import { db } from '@/core/db/database';
import { backupService } from '@/domain/backup/backupService';
import { BACKUP_FORMAT } from '@/domain/backup/types';
import { ADMIN_ID, ENGINEER_ID, actorFor, resetDatabase } from '@/test/database';
import { createSessionAtStep4 } from '@/test/session';

/**
 * Interface tests of Backup & Restore, mounted inside the complete application
 * against the real database. The file download and the file reading are replaced by
 * mocks; everything else is the real service.
 */

const mocks = vi.hoisted(() => ({
  downloadBlob: vi.fn(() => true),
  downloadText: vi.fn(() => true),
  readFileText: vi.fn(),
}));

vi.mock('@/core/utils/download', () => ({
  downloadBlob: mocks.downloadBlob,
  downloadText: mocks.downloadText,
  readFileText: mocks.readFileText,
}));

configure({ asyncUtilTimeout: 15_000 });

let sessionId = '';
let backupJson = '';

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

async function selectBackupFile(): Promise<void> {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error('No file input');
  mocks.readFileText.mockResolvedValue(backupJson);
  await userEvent.upload(
    input,
    new File([backupJson], 'backup.json', { type: 'application/json' }),
  );
}

describe('backup and restore page', () => {
  beforeAll(async () => {
    await resetDatabase();
    const { session } = await createSessionAtStep4();
    sessionId = session.id;
    const admin = await actorFor(ADMIN_ID);
    backupJson = (await backupService.exportFull(admin, 'Backup for the interface test')).json;
  });

  afterAll(() => {
    db.close();
  });

  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem(STORAGE_KEYS.activeUserId, ADMIN_ID);
    mocks.downloadText.mockClear();
    mocks.readFileText.mockReset();
  });

  it('exports the complete database as one JSON file', async () => {
    await renderAt('#/backup-restore');

    await waitFor(() => expect(buttonByText('Export backup')).toBeEnabled());
    await userEvent.click(buttonByText('Export backup'));

    await waitFor(() => expect(mocks.downloadText).toHaveBeenCalledTimes(1));
    const [fileName, content, mimeType] = mocks.downloadText.mock.calls[0] as unknown as [
      string,
      string,
      string,
    ];
    expect(fileName).toMatch(/\.json$/);
    expect(mimeType).toBe('application/json;charset=utf-8');
    const parsed = JSON.parse(content) as { format: string; tables: Record<string, unknown[]> };
    expect(parsed.format).toBe(BACKUP_FORMAT);
    expect(Object.keys(parsed.tables)).toContain('calibration_sessions');
    expect(parsed.tables.calibration_sessions).toHaveLength(1);

    // The export is listed with its hash.
    await waitFor(() => expect(screen.getByText(fileName)).toBeInTheDocument());
  }, 60_000);

  it('validates a backup file and shows the import summary before restoring', async () => {
    await renderAt('#/backup-restore');

    await waitFor(() => expect(buttonByText('Export backup')).toBeEnabled());
    await selectBackupFile();

    await waitFor(() => expect(screen.getByText('Verified')).toBeInTheDocument());
    expect(screen.getByText('Current')).toBeInTheDocument();
    expect(screen.getByText('Restore (merge)')).toBeInTheDocument();
    expect(screen.getByText(/Merge adds the records that are missing/)).toBeInTheDocument();

    const restore = buttonByText('Restore (merge)');
    expect(restore).toBeEnabled();
    await userEvent.click(restore);

    await waitFor(() => expect(screen.getByText(/records written/)).toBeInTheDocument());
    // A merge never overwrites: the session is still the stored one.
    expect(await db.calibration_sessions.get(sessionId)).toBeDefined();
  }, 60_000);

  it('requires the confirmation word before a destructive replace', async () => {
    await renderAt('#/backup-restore');

    await waitFor(() => expect(buttonByText('Export backup')).toBeEnabled());
    await selectBackupFile();
    await waitFor(() => expect(screen.getByText('Verified')).toBeInTheDocument());

    await userEvent.click(screen.getByText('Replace'));
    expect(screen.getByText(/Replace is destructive/)).toBeInTheDocument();
    const replace = buttonByText('Restore (replace)');
    expect(replace).toBeDisabled();

    const confirmation = screen.getByLabelText('Type REPLACE to confirm');
    await userEvent.type(confirmation, 'replace');
    expect(replace).toBeDisabled();

    await userEvent.clear(confirmation);
    await userEvent.type(confirmation, 'REPLACE');
    expect(replace).toBeEnabled();
    await userEvent.click(replace);

    await waitFor(() => expect(screen.getByText(/records written/)).toBeInTheDocument());
    expect(await db.calibration_sessions.get(sessionId)).toBeDefined();
    // The configuration seed is present after the restore.
    expect(await db.acceptance_criteria.count()).toBeGreaterThan(0);
  }, 60_000);

  it('rejects a file that is not a backup', async () => {
    await renderAt('#/backup-restore');

    await waitFor(() => expect(buttonByText('Export backup')).toBeEnabled());
    mocks.readFileText.mockResolvedValue('{"hello":"world"}');
    const input = document.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) throw new Error('No file input');
    await userEvent.upload(input, new File(['{"hello":"world"}'], 'other.json'));

    await waitFor(() => expect(screen.getByText('The file cannot be used')).toBeInTheDocument());
    expect(screen.queryByText('Restore (merge)')).not.toBeInTheDocument();
  }, 60_000);

  it('is read-only for a profile without the backup permission', async () => {
    window.localStorage.setItem(STORAGE_KEYS.activeUserId, ENGINEER_ID);
    await renderAt('#/backup-restore');

    await waitFor(() =>
      expect(
        screen.getByText('Backup and restore require the System Administrator profile.'),
      ).toBeInTheDocument(),
    );
    expect(buttonByText('Export backup')).toBeDisabled();
  }, 60_000);
});
