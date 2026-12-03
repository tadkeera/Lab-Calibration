import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/database';
import { attachmentsService } from '@/domain/attachments/attachmentsService';
import { referenceDocumentsService } from '@/domain/reference-documents/referenceDocumentsService';
import { ValidationError } from '@/domain/shared/errors';
import { ENGINEER_ID, MANAGER_ID, actorFor, resetDatabase } from '@/test/database';

const PDF_ID = 'doc-hplc-9-tests-en-revised';

function pdfFile(name = 'reference.pdf', bytes = [0x25, 0x50, 0x44, 0x46, 0x2d]) {
  return new File([new Uint8Array(bytes)], name, { type: 'application/pdf' });
}

describe('referenceDocumentsService', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('records that the primary reference file is not attached', async () => {
    const document = await referenceDocumentsService.getById(PDF_ID);
    expect(document?.attachmentId).toBeNull();
    expect(document?.documentStatus).toBe('WORKING_TEMPLATE');
  });

  it('denies upload to a profile without criteria:configure', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    await expect(
      referenceDocumentsService.attachFile(PDF_ID, pdfFile(), engineer),
    ).rejects.toBeInstanceOf(Error);
  });

  it('attaches a PDF, stores it locally and links it to the document', async () => {
    const manager = await actorFor(MANAGER_ID);
    const updated = await referenceDocumentsService.attachFile(PDF_ID, pdfFile(), manager);

    expect(updated.attachmentId).not.toBeNull();
    expect(updated.fileName).toBe('reference.pdf');

    const stored = await attachmentsService.getContent(updated.attachmentId!);
    expect(stored?.mimeType).toBe('application/pdf');
    expect(stored?.sizeBytes).toBe(5);
    expect(new Uint8Array(stored!.data)).toEqual(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]));

    const events = await db.audit_events.where('entity').equals('attachment').toArray();
    expect(events).toHaveLength(1);
    expect(events[0]?.action).toBe('ATTACH_FILE');
  });

  it('replaces an existing file and keeps both audit events', async () => {
    const manager = await actorFor(MANAGER_ID);
    const first = await referenceDocumentsService.attachFile(PDF_ID, pdfFile('v1.pdf'), manager);
    const second = await referenceDocumentsService.attachFile(PDF_ID, pdfFile('v2.pdf'), manager);

    expect(second.attachmentId).not.toBe(first.attachmentId);
    expect(await db.attachments.count()).toBe(1);
    const events = await db.audit_events.where('entity').equals('attachment').toArray();
    expect(events.map((event) => event.action).sort()).toEqual([
      'ATTACH_FILE',
      'ATTACH_FILE',
      'DETACH_FILE',
    ]);
  });

  it('rejects files that are not PDF', async () => {
    const manager = await actorFor(MANAGER_ID);
    const textFile = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    await expect(
      referenceDocumentsService.attachFile(PDF_ID, textFile, manager),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('rejects empty files', async () => {
    const manager = await actorFor(MANAGER_ID);
    const empty = new File([], 'empty.pdf', { type: 'application/pdf' });
    await expect(
      referenceDocumentsService.attachFile(PDF_ID, empty, manager),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('removes a file with a reason and keeps the document record', async () => {
    const manager = await actorFor(MANAGER_ID);
    await referenceDocumentsService.attachFile(PDF_ID, pdfFile(), manager);
    const removed = await referenceDocumentsService.removeFile(
      PDF_ID,
      'Wrong revision uploaded',
      manager,
    );
    expect(removed.attachmentId).toBeNull();
    expect(removed.fileName).toBeNull();
    expect(await db.attachments.count()).toBe(0);
    expect(await db.reference_documents.get(PDF_ID)).toBeDefined();
  });

  it('requires a reason to remove a file', async () => {
    const manager = await actorFor(MANAGER_ID);
    await referenceDocumentsService.attachFile(PDF_ID, pdfFile(), manager);
    await expect(
      referenceDocumentsService.removeFile(PDF_ID, 'no', manager),
    ).rejects.toBeInstanceOf(ValidationError);
  });
});
