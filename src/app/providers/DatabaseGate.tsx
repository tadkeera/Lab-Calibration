import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { db } from '@/core/db/database';
import { ensureSeeded } from '@/core/db/seed';
import { toErrorMessage } from '@/domain/shared/errors';
import { ensureMigrationsRecorded } from '@/domain/migrations/migrationsService';
import { AppLoadingScreen } from '@/components/feedback/AppLoadingScreen';
import { DatabaseErrorScreen } from '@/components/feedback/DatabaseErrorScreen';

type GateStatus = 'loading' | 'ready' | 'error';

/**
 * Opens the local database, applies the configuration seed and records schema
 * migrations before any feature is rendered. Nothing is shown until the database
 * is ready, so no page can read from a half-initialized store.
 */
export function DatabaseGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [status, setStatus] = useState<GateStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');

    void (async () => {
      try {
        await db.open();
        await ensureSeeded();
        await ensureMigrationsRecorded();
        if (!cancelled) {
          setError(null);
          setStatus('ready');
        }
      } catch (cause) {
        if (!cancelled) {
          setError(toErrorMessage(cause));
          setStatus('error');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  if (status === 'loading') {
    return <AppLoadingScreen message={t('app.loadingDatabase')} />;
  }
  if (status === 'error') {
    return <DatabaseErrorScreen message={error ?? t('common.unknown')} onRetry={retry} />;
  }
  return <>{children}</>;
}
