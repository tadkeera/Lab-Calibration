import { attachmentsService } from '@/domain/attachments/attachmentsService';
import { NotFoundError } from '@/domain/shared/errors';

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
  const blob = new Blob([attachment.data], { type: attachment.mimeType });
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
