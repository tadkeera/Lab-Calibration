import {
  ATTACHMENT_MIME_TYPE,
  attachmentsService,
  hasPdfSignature,
} from '@/domain/attachments/attachmentsService';
import { NotFoundError, ValidationError } from '@/domain/shared/errors';

/**
 * Opens or downloads a file stored in IndexedDB.
 *
 * Object URLs are revoked shortly after use so the binary payload does not stay in
 * memory for the lifetime of the page.
 */
export async function openAttachment(
  attachmentId: string,
  mode: 'open' | 'download',
): Promise<void> {
  const attachment = await attachmentsService.getContent(attachmentId);
  if (!attachment) {
    throw new NotFoundError(`Attachment not found: ${attachmentId}`);
  }
  // The type is fixed and the content is checked again, so a record that was altered
  // in the browser profile cannot be opened as an HTML document of this origin.
  if (!hasPdfSignature(attachment.data)) {
    throw new ValidationError('Invalid attachment', [
      'file: the stored content is not a PDF document (the PDF signature is missing)',
    ]);
  }
  const blob = new Blob([attachment.data], { type: ATTACHMENT_MIME_TYPE });
  const url = URL.createObjectURL(blob);

  if (mode === 'open') {
    window.open(url, '_blank', 'noopener,noreferrer');
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return;
  }

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = attachment.fileName;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
