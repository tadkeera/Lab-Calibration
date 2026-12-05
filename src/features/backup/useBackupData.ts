import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db/database';
import type { AttachmentMetadata } from '@/domain/attachments/types';
import { backupService } from '@/domain/backup/backupService';

/** Reactive data of the backup module. `undefined` means "still loading". */

/** Backups exported by this installation, newest first. */
export function useBackupRecords() {
  return useLiveQuery(() => backupService.listRecords(), [], undefined);
}

/** Metadata of the files stored inside the database (the content is not kept in memory). */
export function useAttachmentList(): AttachmentMetadata[] | undefined {
  return useLiveQuery(
    async () => {
      const attachments = await db.attachments.orderBy('createdAt').reverse().toArray();
      return attachments.map(({ data: _data, ...metadata }) => metadata);
    },
    [],
    undefined,
  );
}
