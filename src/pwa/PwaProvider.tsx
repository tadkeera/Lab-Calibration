import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, Button, Space } from 'antd';
import { DownloadOutlined, ReloadOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useOnlineStatus } from '@/core/hooks/useOnlineStatus';
import { PwaContext, usePwa, type PwaContextValue } from './pwaContext';
import { serviceWorker, type ServiceWorkerState } from './serviceWorker';

/**
 * Progressive web app state and notices (master prompt, section 24).
 *
 * - install prompt: offered when the browser says the application can be installed;
 * - update notification: shown when a new version is waiting; the page is reloaded
 *   only after the operator confirms;
 * - offline notice: shown while the browser has no network connection.
 */

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

export function PwaProvider({ children }: { children: ReactNode }) {
  const [sw, setSw] = useState<ServiceWorkerState>(() => serviceWorker.getState());
  const [prompt, setPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installDismissed, setInstallDismissed] = useState(false);
  const [offlineReadyDismissed, setOfflineReadyDismissed] = useState(false);
  const online = useOnlineStatus();
  const promptRef = useRef<BeforeInstallPromptEvent | null>(null);
  promptRef.current = prompt;

  useEffect(() => {
    const unsubscribe = serviceWorker.subscribe(setSw);
    void serviceWorker.register();
    return unsubscribe;
  }, []);

  useEffect(() => {
    const onBeforeInstall = (event: Event): void => {
      event.preventDefault();
      setPrompt(event as BeforeInstallPromptEvent);
      setInstallDismissed(false);
    };
    const onInstalled = (): void => setPrompt(null);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = useCallback(async () => {
    const event = promptRef.current;
    if (!event) return;
    await event.prompt();
    await event.userChoice;
    setPrompt(null);
  }, []);

  const value = useMemo<PwaContextValue>(
    () => ({
      sw,
      online,
      canInstall: prompt !== null && !installDismissed,
      offlineReadyNotice: sw.offlineReady && !offlineReadyDismissed,
      dismissOfflineReady: () => setOfflineReadyDismissed(true),
      dismissInstall: () => setInstallDismissed(true),
      install,
      update: () => serviceWorker.applyUpdate(),
      dismissUpdate: () => serviceWorker.dismissUpdate(),
    }),
    [sw, online, prompt, installDismissed, offlineReadyDismissed, install],
  );

  return <PwaContext.Provider value={value}>{children}</PwaContext.Provider>;
}

/** Notices shown above the page content: update, install, offline. */
export function PwaNoticeBar() {
  const { t } = useTranslation();
  const {
    sw,
    online,
    canInstall,
    offlineReadyNotice,
    dismissOfflineReady,
    dismissInstall,
    install,
    update,
    dismissUpdate,
  } = usePwa();

  if (online && !sw.needRefresh && !canInstall && !offlineReadyNotice) return null;

  return (
    <Space direction="vertical" size={8} style={{ width: '100%', marginBottom: 16 }}>
      {sw.needRefresh ? (
        <Alert
          type="info"
          showIcon
          message={t('pwa.update.available')}
          description={t('pwa.update.hint')}
          action={
            <Space wrap>
              <Button size="small" type="primary" icon={<ReloadOutlined />} onClick={update}>
                {t('pwa.update.action')}
              </Button>
              <Button size="small" onClick={dismissUpdate}>
                {t('pwa.update.later')}
              </Button>
            </Space>
          }
        />
      ) : null}

      {canInstall ? (
        <Alert
          type="info"
          showIcon
          icon={<DownloadOutlined />}
          message={t('pwa.install.message')}
          action={
            <Space wrap>
              <Button size="small" type="primary" onClick={() => void install()}>
                {t('pwa.install.action')}
              </Button>
              <Button size="small" onClick={dismissInstall}>
                {t('pwa.install.later')}
              </Button>
            </Space>
          }
        />
      ) : null}

      {offlineReadyNotice ? (
        <Alert
          type="success"
          showIcon
          closable
          message={t('pwa.offlineReady')}
          onClose={dismissOfflineReady}
        />
      ) : null}

      {!online ? <Alert type="warning" showIcon message={t('pwa.offline.banner')} /> : null}
    </Space>
  );
}
