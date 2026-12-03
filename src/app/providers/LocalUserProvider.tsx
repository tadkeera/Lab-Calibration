import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { STORAGE_KEYS } from '@/core/config/app';
import { recordAuditEvent } from '@/domain/audit/auditService';
import { identityRepository } from '@/domain/identity/identityRepository';
import type { ActorContext, User } from '@/domain/identity/types';

/* eslint-disable react-refresh/only-export-components */

export interface LocalUserContextValue {
  users: User[];
  /** The profile that performs actions in this browser. */
  activeUser: User | null;
  /** Active profile resolved with its role and permissions. */
  actor: ActorContext | null;
  loading: boolean;
  switchUser: (userId: string) => Promise<void>;
}

const LocalUserContext = createContext<LocalUserContextValue | null>(null);

function readStoredUserId(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEYS.activeUserId);
  } catch {
    return null;
  }
}

/**
 * Tracks the active local profile.
 *
 * This is not authentication: profiles exist so that every action and every audit
 * record identifies the role that performed it. Permissions are enforced in the
 * browser only.
 */
export function LocalUserProvider({ children }: { children: ReactNode }) {
  const users = useLiveQuery(() => identityRepository.listUsers(), [], undefined);
  const [activeUserId, setActiveUserId] = useState<string | null>(readStoredUserId);
  const [actor, setActor] = useState<ActorContext | null>(null);

  const activeUser = useMemo<User | null>(() => {
    if (!users) return null;
    const stored = users.find((user) => user.id === activeUserId && user.active);
    if (stored) return stored;
    // First launch (or a stored profile that no longer exists): the engineer is the
    // profile that registers instruments and enters data, so it is the default.
    const active = users.filter((user) => user.active);
    return active.find((user) => user.roleId === 'ENGINEER') ?? active[0] ?? null;
  }, [users, activeUserId]);

  useEffect(() => {
    let cancelled = false;
    if (!activeUser) {
      setActor(null);
      return undefined;
    }
    void identityRepository.getActor(activeUser.id).then((resolved) => {
      if (!cancelled) setActor(resolved);
    });
    return () => {
      cancelled = true;
    };
  }, [activeUser]);

  const switchUser = useCallback(async (userId: string) => {
    const next = await identityRepository.getActor(userId);
    if (!next) return;
    try {
      window.localStorage.setItem(STORAGE_KEYS.activeUserId, userId);
    } catch {
      // Ignore storage errors; the selection still applies for this session.
    }
    setActiveUserId(userId);
    await recordAuditEvent(
      {
        action: 'SWITCH_PROFILE',
        entity: 'user',
        entityId: userId,
        newValue: { userId, userName: next.userName, role: next.role },
      },
      next,
    );
  }, []);

  const value = useMemo<LocalUserContextValue>(
    () => ({
      users: users ?? [],
      activeUser,
      actor,
      loading: users === undefined,
      switchUser,
    }),
    [users, activeUser, actor, switchUser],
  );

  return <LocalUserContext.Provider value={value}>{children}</LocalUserContext.Provider>;
}

export function useLocalUser(): LocalUserContextValue {
  const context = useContext(LocalUserContext);
  if (!context) {
    throw new Error('useLocalUser must be used inside LocalUserProvider');
  }
  return context;
}
