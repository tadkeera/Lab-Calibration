import { useCallback, useEffect, useState } from 'react';
import { Alert, App, Button, Card, Descriptions, Modal, Space, Table, Typography } from 'antd';
import { ClearOutlined, ReloadOutlined, SyncOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { formatBytes } from '@/core/utils/format';
import { StatusTag } from '@/components/status/StatusTag';
import { useLanguage } from '@/core/i18n/useLanguage';
import { usePwa } from '@/pwa/pwaContext';
import { serviceWorker, type CacheSummary } from '@/pwa/serviceWorker';

const { Paragraph } = Typography;

/**
 * Offline & cache (master prompt, section 24): state of the service worker, the
 * cached application files, and the controls to check for a new version, rebuild the
 * offline copy or delete it.
 *
 * None of these actions touches the laboratory data: the database is a separate
 * storage area (IndexedDB) from the application cache.
 */
export function OfflineCacheTab() {
  const { t } = useTranslation();
  const lang = useLanguage();
  const { message } = App.useApp();
  const { sw } = usePwa();
  const [caches, setCaches] = useState<CacheSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [usage, setUsage] = useState<number | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setCaches(await serviceWorker.listCaches());
      if (navigator.storage?.estimate) {
        const estimate = await navigator.storage.estimate();
        setUsage(estimate.usage ?? null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh, sw.registered]);

  const handleCheck = async () => {
    const result = await serviceWorker.checkForUpdate();
    if (result === 'CHECKED') {
      void message.info(
        serviceWorker.getState().needRefresh
          ? t('settings.offline.updateFound')
          : t('settings.offline.upToDate'),
      );
    } else {
      void message.warning(t('settings.offline.checkUnavailable'));
    }
    await refresh();
  };

  const handleRebuild = () => {
    Modal.confirm({
      title: t('settings.offline.rebuild.title'),
      content: t('settings.offline.rebuild.description'),
      okText: t('settings.offline.rebuild.ok'),
      cancelText: t('common.cancel'),
      onOk: async () => {
        await serviceWorker.rebuild();
        await refresh();
        void message.success(t('settings.offline.rebuild.done'));
      },
    });
  };

  const handleClear = () => {
    Modal.confirm({
      title: t('settings.offline.clear.title'),
      content: t('settings.offline.clear.description'),
      okText: t('settings.offline.clear.ok'),
      okButtonProps: { danger: true },
      cancelText: t('common.cancel'),
      onOk: async () => {
        const deleted = await serviceWorker.clearCaches();
        await refresh();
        void message.success(t('settings.offline.clear.done', { total: deleted }));
      },
    });
  };

  const workerLabel = !sw.supported
    ? t('settings.offline.worker.unsupported')
    : sw.registered
      ? t('settings.offline.worker.registered')
      : import.meta.env.PROD
        ? t('settings.offline.worker.unregistered')
        : t('settings.offline.worker.development');

  return (
    <Space direction="vertical" size={20} style={{ width: '100%' }}>
      <Alert type="info" showIcon message={t('settings.offline.dataNotice')} />
      {sw.error ? <Alert type="error" showIcon message={sw.error} /> : null}

      <Descriptions column={1} bordered size="small">
        <Descriptions.Item label={t('settings.offline.worker.label')}>
          <StatusTag tone={sw.registered ? 'success' : 'neutral'} label={workerLabel} />
        </Descriptions.Item>
        <Descriptions.Item label={t('settings.offline.copy.label')}>
          <StatusTag
            tone={sw.offlineReady ? 'success' : 'neutral'}
            label={
              sw.offlineReady
                ? t('settings.offline.copy.ready')
                : t('settings.offline.copy.notReady')
            }
          />
        </Descriptions.Item>
        <Descriptions.Item label={t('settings.offline.update.label')}>
          {sw.needRefresh ? (
            <StatusTag tone="info" label={t('settings.offline.update.waiting')} />
          ) : (
            <StatusTag tone="neutral" label={t('settings.offline.update.none')} />
          )}
        </Descriptions.Item>
        <Descriptions.Item label={t('settings.storage.quota')}>
          {usage === null ? t('common.notAvailable') : formatBytes(usage, lang)}
        </Descriptions.Item>
      </Descriptions>

      <Space wrap>
        <Button
          icon={<SyncOutlined />}
          disabled={!sw.registered}
          onClick={() => void handleCheck()}
        >
          {t('settings.offline.actions.check')}
        </Button>
        <Button icon={<ReloadOutlined />} disabled={!sw.supported} onClick={handleRebuild}>
          {t('settings.offline.actions.rebuild')}
        </Button>
        <Button
          danger
          icon={<ClearOutlined />}
          disabled={caches.length === 0}
          onClick={handleClear}
        >
          {t('settings.offline.actions.clear')}
        </Button>
      </Space>

      <Card size="small" title={t('settings.offline.caches.title')}>
        <Paragraph type="secondary">{t('settings.offline.caches.description')}</Paragraph>
        <Table
          size="small"
          rowKey="name"
          pagination={false}
          loading={loading}
          dataSource={caches}
          locale={{ emptyText: t('settings.offline.caches.empty') }}
          columns={[
            { title: t('settings.offline.caches.name'), dataIndex: 'name', key: 'name' },
            {
              title: t('settings.offline.caches.entries'),
              dataIndex: 'entries',
              key: 'entries',
              width: 140,
              align: 'end',
            },
          ]}
        />
      </Card>
    </Space>
  );
}
