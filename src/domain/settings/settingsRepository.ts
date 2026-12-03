import { db } from '@/core/db/database';
import { nowIso } from '@/core/services/clock';
import type { ActorContext } from '@/domain/identity/types';
import type { ApplicationSetting } from './types';

export const settingsRepository = {
  get(key: string): Promise<ApplicationSetting | undefined> {
    return db.application_settings.get(key);
  },

  async getValue<T>(key: string): Promise<T | undefined> {
    const setting = await db.application_settings.get(key);
    return setting ? (setting.value as T) : undefined;
  },

  async set(key: string, value: unknown, actor: ActorContext): Promise<ApplicationSetting> {
    const setting: ApplicationSetting = {
      key,
      value,
      updatedAt: nowIso(),
      updatedBy: actor.userId,
      updatedByName: actor.userName,
    };
    await db.application_settings.put(setting);
    return setting;
  },
};
