import { afterEach, describe, expect, it, vi } from 'vitest';
import { serviceWorker } from './serviceWorker';

/**
 * Cache Storage is shared by every application of an origin. The settings page lists
 * and deletes the caches of the application shell, so it must never touch a cache
 * that belongs to another application on the same origin.
 */

interface FakeCacheStorage {
  keys: () => Promise<string[]>;
  open: (name: string) => Promise<{ keys: () => Promise<unknown[]> }>;
  delete: (name: string) => Promise<boolean>;
}

/** Installs a Cache Storage with the given names; `entries` is the size of each cache. */
function stubCaches(entries: Record<string, number>): { deleted: string[] } {
  const deleted: string[] = [];
  const storage: FakeCacheStorage = {
    keys: async () => Object.keys(entries),
    open: async (name: string) => ({
      keys: async () => new Array<unknown>(entries[name] ?? 0).fill({}),
    }),
    delete: async (name: string) => {
      deleted.push(name);
      delete entries[name];
      return true;
    },
  };
  vi.stubGlobal('caches', storage);
  return { deleted };
}

// The tests run without a registration, so the scope is derived from the page URL.
const own = `workbox-precache-v2-${new URL('./', window.location.href).href}`;

describe('serviceWorker caches', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('lists only the caches of this application', async () => {
    stubCaches({
      [own]: 104,
      'workbox-precache-v2-https://example.github.io/other-application/': 12,
      'unrelated-cache': 3,
    });

    await expect(serviceWorker.listCaches()).resolves.toEqual([{ name: own, entries: 104 }]);
  });

  it('deletes only the caches of this application', async () => {
    const { deleted } = stubCaches({
      [own]: 104,
      'workbox-precache-v2-https://example.github.io/other-application/': 12,
      'unrelated-cache': 3,
    });

    await expect(serviceWorker.clearCaches()).resolves.toBe(1);
    expect(deleted).toEqual([own]);
    await expect(serviceWorker.listCaches()).resolves.toEqual([]);
  });

  it('reports nothing when the browser has no Cache Storage', async () => {
    await expect(serviceWorker.listCaches()).resolves.toEqual([]);
    await expect(serviceWorker.clearCaches()).resolves.toBe(0);
  });
});
