import { describe, expect, it } from 'vitest';
import { ValidationError } from '@/domain/shared/errors';
import {
  ATTACHMENT_MIME_TYPE,
  hasPdfSignature,
  prepareAttachment,
  validateAttachmentFile,
} from './attachmentsService';

/**
 * Attachments are controlled source documents. The type reported by the browser is
 * taken from the file name, so the content itself is what decides what is stored.
 */

const PDF = '%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n';

function file(content: string, name = 'document.pdf', type = 'application/pdf'): File {
  return new File([content], name, { type });
}

/** The issues of the validation error a call throws. */
function issuesOf(call: () => unknown): readonly string[] {
  try {
    call();
  } catch (error) {
    if (error instanceof ValidationError) return error.issues;
    throw error;
  }
  throw new Error('the call did not throw');
}

describe('hasPdfSignature', () => {
  it('recognises the signature of a PDF document', () => {
    expect(hasPdfSignature(new TextEncoder().encode(PDF).buffer)).toBe(true);
  });

  it('rejects content that does not start with the signature', () => {
    expect(hasPdfSignature(new TextEncoder().encode('<html><script></script></html>').buffer)).toBe(
      false,
    );
    expect(hasPdfSignature(new TextEncoder().encode('PDF-1.7').buffer)).toBe(false);
    expect(hasPdfSignature(new ArrayBuffer(4))).toBe(false);
    expect(hasPdfSignature(new ArrayBuffer(0))).toBe(false);
  });
});

describe('validateAttachmentFile', () => {
  it('accepts a PDF file within the size limit', () => {
    expect(() => validateAttachmentFile(file(PDF))).not.toThrow();
  });

  it('refuses another type, an empty file and a file over the limit', () => {
    expect(() => validateAttachmentFile(file(PDF, 'document.html', 'text/html'))).toThrow(
      ValidationError,
    );
    expect(() => validateAttachmentFile(file(PDF, 'document.pdf', ''))).toThrow(ValidationError);
    expect(() => validateAttachmentFile(file('', 'empty.pdf'))).toThrow(ValidationError);

    const tooLarge = { type: 'application/pdf', size: 50 * 1024 * 1024 + 1 } as File;
    expect(() => validateAttachmentFile(tooLarge)).toThrow(ValidationError);
    expect(issuesOf(() => validateAttachmentFile(tooLarge))).toEqual([
      'file: the file exceeds the 52428800 byte limit',
    ]);
  });
});

describe('prepareAttachment', () => {
  it('stores a PDF with a fixed type and its SHA-256 hash', async () => {
    const prepared = await prepareAttachment(file(PDF));

    expect(prepared.mimeType).toBe(ATTACHMENT_MIME_TYPE);
    expect(prepared.fileName).toBe('document.pdf');
    expect(prepared.sizeBytes).toBe(new TextEncoder().encode(PDF).byteLength);
    expect(prepared.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(new TextDecoder().decode(prepared.data)).toBe(PDF);
  });

  it('refuses a file that declares the PDF type but is not a PDF', async () => {
    const disguised = file('<html><script>alert(1)</script></html>', 'document.pdf');

    await expect(prepareAttachment(disguised)).rejects.toThrow(ValidationError);
    await expect(prepareAttachment(disguised)).rejects.toMatchObject({
      issues: ['file: the content is not a PDF document (the PDF signature is missing)'],
    });
  });
});
