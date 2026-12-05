import { useState } from 'react';
import { App, Button, Card, Space, Typography } from 'antd';
import { DownloadOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useLocalUser } from '@/app/providers/LocalUserProvider';
import { downloadText } from '@/core/utils/download';
import type { ActorContext } from '@/domain/identity/types';
import { sessionExportService, type SessionExport } from '@/domain/reports/sessionExportService';
import { toErrorMessage } from '@/domain/shared/errors';
import { hasPermission } from '@/domain/shared/requirePermission';

const { Paragraph } = Typography;

/**
 * Exports of the data of one calibration session: raw readings, calculated results,
 * graph specifications and approval history. The files are for use outside the
 * application; they are not backups.
 */

export interface SessionExportPanelProps {
  sessionId: string;
}

const EXPORTS = [
  { key: 'readings', action: sessionExportService.readingsCsv },
  { key: 'results', action: sessionExportService.resultsCsv },
  { key: 'graphs', action: sessionExportService.graphsJson },
  { key: 'history', action: sessionExportService.approvalHistoryCsv },
] as const;

export function SessionExportPanel({ sessionId }: SessionExportPanelProps) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const { actor } = useLocalUser();
  const [busy, setBusy] = useState<string | null>(null);
  const allowed = hasPermission(actor, 'report:generate');

  const run = async (
    key: string,
    action: (id: string, actor: ActorContext) => Promise<SessionExport>,
  ) => {
    if (!actor) return;
    setBusy(key);
    try {
      const file = await action(sessionId, actor);
      const started = downloadText(file.fileName, file.content, file.mimeType);
      if (started) {
        void message.success(t('reports.exports.success', { file: file.fileName }));
      } else {
        void message.error(t('reports.exports.unavailable'));
      }
    } catch (error) {
      void message.error(`${t('reports.exports.failed')}: ${toErrorMessage(error)}`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card style={{ borderRadius: 14, marginBottom: 16 }} title={t('reports.exports.title')}>
      <Paragraph type="secondary">{t('reports.exports.description')}</Paragraph>
      <Space wrap>
        {EXPORTS.map((item) => (
          <Button
            key={item.key}
            icon={<DownloadOutlined />}
            loading={busy === item.key}
            disabled={!allowed || busy !== null}
            onClick={() => void run(item.key, item.action)}
          >
            {t(`reports.exports.${item.key}`)}
          </Button>
        ))}
      </Space>
    </Card>
  );
}
