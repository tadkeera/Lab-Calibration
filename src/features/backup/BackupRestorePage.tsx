import { useMemo, useState } from 'react';
import {
  Alert,
  App,
  Button,
  Card,
  Descriptions,
  Input,
  Radio,
  Space,
  Table,
  Typography,
  Upload,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  CloudDownloadOutlined,
  CloudUploadOutlined,
  DownloadOutlined,
  InboxOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useLocalUser } from '@/app/providers/LocalUserProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatusTag } from '@/components/status/StatusTag';
import { downloadBlob, downloadText, readFileText } from '@/core/utils/download';
import { formatBytes, formatDateTime } from '@/core/utils/format';
import { useLanguage } from '@/core/i18n/useLanguage';
import type { AttachmentMetadata } from '@/domain/attachments/types';
import { MAX_BACKUP_FILE_BYTES } from '@/domain/backup/backupFile';
import { backupService } from '@/domain/backup/backupService';
import {
  REPLACE_CONFIRMATION,
  type BackupInspection,
  type BackupRecord,
  type BackupTableComparison,
  type RestoreMode,
  type RestoreSummary,
} from '@/domain/backup/types';
import { toErrorMessage } from '@/domain/shared/errors';
import type { Tone } from '@/theme/tokens';
import { hasPermission } from '@/domain/shared/requirePermission';
import { useAttachmentList, useBackupRecords } from './useBackupData';

const { Text, Paragraph } = Typography;

function integrityTone(integrity: BackupInspection['integrity']): Tone {
  if (integrity === 'VERIFIED') return 'success';
  if (integrity === 'MISMATCH') return 'danger';
  return 'warning';
}

function schemaTone(compatibility: BackupInspection['schemaCompatibility']): Tone {
  if (compatibility === 'CURRENT') return 'success';
  return compatibility === 'OLDER' ? 'warning' : 'danger';
}

/**
 * Backup & Restore (master prompt, section 25).
 *
 * Export of the complete database as one JSON file with an integrity hash, validation
 * of a backup file with an import summary, and a restore that either merges (never
 * overwriting a stored record) or replaces the local database after an explicit
 * confirmation.
 */
export function BackupRestorePage() {
  const { t } = useTranslation();
  const lang = useLanguage();
  const { message } = App.useApp();
  const { actor } = useLocalUser();
  const canManage = hasPermission(actor, 'backup:manage');
  const records = useBackupRecords();
  const attachments = useAttachmentList();

  const [notes, setNotes] = useState('');
  const [exporting, setExporting] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [raw, setRaw] = useState<string | null>(null);
  const [inspection, setInspection] = useState<BackupInspection | null>(null);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [inspecting, setInspecting] = useState(false);
  const [mode, setMode] = useState<RestoreMode>('MERGE');
  const [confirmation, setConfirmation] = useState('');
  const [restoring, setRestoring] = useState(false);
  const [summary, setSummary] = useState<RestoreSummary | null>(null);

  const handleExport = async () => {
    if (!actor) return;
    setExporting(true);
    try {
      const result = await backupService.exportFull(actor, notes);
      downloadText(result.record.fileName, result.json, 'application/json;charset=utf-8');
      setNotes('');
      void message.success(t('backup.export.success'));
    } catch (error) {
      void message.error(`${t('backup.export.failed')}: ${toErrorMessage(error)}`);
    } finally {
      setExporting(false);
    }
  };

  const handleFile = async (file: File) => {
    if (!actor) return;
    setFileName(file.name);
    setSummary(null);
    setInspection(null);
    setInspectError(null);
    setConfirmation('');
    if (file.size > MAX_BACKUP_FILE_BYTES) {
      // Reading a file of this size as one string would exhaust the memory of the tab.
      setInspectError(
        t('backup.restore.tooLarge', { size: formatBytes(MAX_BACKUP_FILE_BYTES, lang) }),
      );
      return;
    }
    setInspecting(true);
    try {
      const text = await readFileText(file);
      setRaw(text);
      setInspection(await backupService.inspect(text, actor));
    } catch (error) {
      setRaw(null);
      setInspectError(toErrorMessage(error));
    } finally {
      setInspecting(false);
    }
  };

  const handleRestore = async () => {
    if (!actor || !raw) return;
    setRestoring(true);
    try {
      const result = await backupService.restore(raw, { mode, confirmation }, actor);
      setSummary(result);
      setInspection(null);
      setRaw(null);
      setFileName(null);
      setConfirmation('');
      void message.success(t('backup.restore.success'));
    } catch (error) {
      void message.error(`${t('backup.restore.failed')}: ${toErrorMessage(error)}`);
    } finally {
      setRestoring(false);
    }
  };

  const handleAttachment = async (attachment: AttachmentMetadata) => {
    if (!actor) return;
    try {
      const file = await backupService.exportAttachment(attachment.id, actor);
      downloadBlob(file.fileName, new Blob([file.data], { type: file.mimeType }));
    } catch (error) {
      void message.error(toErrorMessage(error));
    }
  };

  const recordColumns: ColumnsType<BackupRecord> = useMemo(
    () => [
      {
        title: t('backup.export.columns.fileName'),
        dataIndex: 'fileName',
        key: 'fileName',
      },
      {
        title: t('backup.export.columns.createdAt'),
        dataIndex: 'createdAt',
        key: 'createdAt',
        render: (value: string) => formatDateTime(value),
      },
      {
        title: t('backup.export.columns.createdBy'),
        dataIndex: 'createdByName',
        key: 'createdBy',
      },
      {
        title: t('backup.export.columns.size'),
        dataIndex: 'sizeBytes',
        key: 'size',
        render: (value: number) => formatBytes(value, lang),
      },
      {
        title: t('backup.export.columns.schemaVersion'),
        dataIndex: 'schemaVersion',
        key: 'schemaVersion',
      },
      {
        title: t('backup.export.columns.hash'),
        dataIndex: 'sha256',
        key: 'sha256',
        render: (value: string | null) =>
          value ? <Text code>{`${value.slice(0, 16)}…`}</Text> : '—',
      },
      {
        title: t('backup.export.columns.notes'),
        dataIndex: 'notes',
        key: 'notes',
        render: (value: string) => value || '—',
      },
    ],
    [t, lang],
  );

  const hasOrphans = inspection?.comparisons.some((entry) => entry.orphans > 0) ?? false;

  const comparisonColumns: ColumnsType<BackupTableComparison> = useMemo(
    () => [
      { title: t('backup.restore.columns.table'), dataIndex: 'table', key: 'table' },
      {
        title: t('backup.restore.columns.inBackup'),
        dataIndex: 'inBackup',
        key: 'inBackup',
        align: 'end',
      },
      {
        title: t('backup.restore.columns.existing'),
        dataIndex: 'existing',
        key: 'existing',
        align: 'end',
      },
      {
        title: t('backup.restore.columns.newRecords'),
        dataIndex: 'newRecords',
        key: 'newRecords',
        align: 'end',
      },
      {
        title: t('backup.restore.columns.duplicates'),
        dataIndex: 'duplicates',
        key: 'duplicates',
        align: 'end',
      },
      {
        title: t('backup.restore.columns.changed'),
        dataIndex: 'changed',
        key: 'changed',
        align: 'end',
      },
      {
        title: t('backup.restore.columns.uniqueConflicts'),
        dataIndex: 'uniqueConflicts',
        key: 'uniqueConflicts',
        align: 'end',
      },
      // Only shown when a session of the file cannot be added.
      ...(hasOrphans
        ? [
            {
              title: t('backup.restore.columns.orphans'),
              dataIndex: 'orphans',
              key: 'orphans',
              align: 'end' as const,
            },
          ]
        : []),
    ],
    [t, hasOrphans],
  );

  const resultColumns: ColumnsType<RestoreSummary['tables'][number]> = [
    { title: t('backup.restore.columns.table'), dataIndex: 'table', key: 'table' },
    {
      title: t('backup.restore.columns.inBackup'),
      dataIndex: 'inBackup',
      key: 'inBackup',
      align: 'end',
    },
    {
      title: t('backup.restore.columns.written'),
      dataIndex: 'written',
      key: 'written',
      align: 'end',
    },
    {
      title: t('backup.restore.columns.skipped'),
      dataIndex: 'skipped',
      key: 'skipped',
      align: 'end',
    },
  ];

  const attachmentColumns: ColumnsType<AttachmentMetadata> = [
    { title: t('common.file'), dataIndex: 'fileName', key: 'fileName' },
    {
      title: t('common.createdAt'),
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (value: string) => formatDateTime(value),
    },
    {
      title: t('backup.export.columns.size'),
      dataIndex: 'sizeBytes',
      key: 'sizeBytes',
      render: (value: number) => formatBytes(value, lang),
    },
    {
      title: t('common.actions'),
      key: 'actions',
      render: (_, attachment) => (
        <Button
          icon={<DownloadOutlined />}
          disabled={!canManage}
          onClick={() => void handleAttachment(attachment)}
        >
          {t('backup.attachments.action')}
        </Button>
      ),
    },
  ];

  const canRestore =
    inspection !== null &&
    inspection.restorable &&
    (mode === 'MERGE' || confirmation === REPLACE_CONFIRMATION);

  return (
    <>
      <PageHeader
        icon={<CloudUploadOutlined />}
        title={t('nav.backupRestore')}
        subtitle={t('backup.subtitle')}
      />

      {!canManage ? (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message={t('backup.permission')}
        />
      ) : null}

      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        <Card
          style={{ borderRadius: 14 }}
          title={t('backup.export.title')}
          extra={
            <Button
              type="primary"
              icon={<CloudDownloadOutlined />}
              loading={exporting}
              disabled={!canManage}
              onClick={() => void handleExport()}
            >
              {t('backup.export.action')}
            </Button>
          }
        >
          <Paragraph type="secondary">{t('backup.export.description')}</Paragraph>
          <Input.TextArea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder={t('backup.export.notesPlaceholder')}
            maxLength={1000}
            rows={2}
            disabled={!canManage}
            aria-label={t('backup.export.notes')}
            style={{ maxWidth: 640, marginBottom: 16 }}
          />
          <Table
            rowKey="id"
            size="small"
            columns={recordColumns}
            dataSource={records ?? []}
            loading={records === undefined}
            pagination={{ pageSize: 5, showSizeChanger: false }}
            locale={{ emptyText: t('backup.export.empty') }}
            scroll={{ x: 900 }}
          />
        </Card>

        <Card style={{ borderRadius: 14 }} title={t('backup.restore.title')}>
          <Paragraph type="secondary">{t('backup.restore.description')}</Paragraph>
          <Upload.Dragger
            accept="application/json,.json"
            showUploadList={false}
            disabled={!canManage || inspecting}
            beforeUpload={(file) => {
              void handleFile(file as unknown as File);
              return false;
            }}
          >
            <p className="ant-upload-drag-icon">
              <InboxOutlined />
            </p>
            <p className="ant-upload-text">{t('backup.restore.select')}</p>
            {fileName ? <Text type="secondary">{fileName}</Text> : null}
          </Upload.Dragger>

          {inspectError ? (
            <Alert
              type="error"
              showIcon
              style={{ marginTop: 16 }}
              message={t('backup.restore.invalid')}
              description={inspectError}
            />
          ) : null}

          {inspection ? (
            <Space direction="vertical" size={16} style={{ width: '100%', marginTop: 16 }}>
              <Descriptions size="small" bordered column={{ xs: 1, md: 2 }}>
                <Descriptions.Item label={t('backup.restore.integrityLabel')}>
                  <StatusTag
                    tone={integrityTone(inspection.integrity)}
                    label={t(`backup.restore.integrity.${inspection.integrity}`)}
                  />
                </Descriptions.Item>
                <Descriptions.Item label={t('backup.restore.schemaLabel')}>
                  <StatusTag
                    tone={schemaTone(inspection.schemaCompatibility)}
                    label={t(`backup.restore.schema.${inspection.schemaCompatibility}`)}
                  />
                </Descriptions.Item>
                <Descriptions.Item label={t('backup.restore.exportedAt')}>
                  {formatDateTime(inspection.file.exportedAt)}
                </Descriptions.Item>
                <Descriptions.Item label={t('backup.restore.exportedBy')}>
                  {inspection.file.exportedBy.userName} · {inspection.file.exportedBy.role}
                </Descriptions.Item>
                <Descriptions.Item label={t('backup.restore.appVersion')}>
                  {inspection.file.appVersion}
                </Descriptions.Item>
                <Descriptions.Item label={t('backup.restore.records')}>
                  {inspection.totals.records}
                </Descriptions.Item>
                <Descriptions.Item label={t('backup.restore.attachments')}>
                  {inspection.totals.attachments} ·{' '}
                  {formatBytes(inspection.totals.attachmentBytes, lang)}
                </Descriptions.Item>
                <Descriptions.Item label={t('backup.restore.sessions')}>
                  {inspection.sessions.count}
                  {inspection.sessions.from
                    ? ` · ${inspection.sessions.from} → ${inspection.sessions.to}`
                    : ''}
                </Descriptions.Item>
              </Descriptions>

              {inspection.issues.length > 0 ? (
                <Alert
                  type="error"
                  showIcon
                  message={t('backup.restore.issues')}
                  description={
                    <ul style={{ margin: 0, paddingInlineStart: 18 }}>
                      {inspection.issues.map((issue) => (
                        <li key={issue}>{issue}</li>
                      ))}
                    </ul>
                  }
                />
              ) : null}
              {inspection.warnings.length > 0 ? (
                <Alert
                  type="warning"
                  showIcon
                  message={t('backup.restore.warnings')}
                  description={
                    <ul style={{ margin: 0, paddingInlineStart: 18 }}>
                      {inspection.warnings.map((warning) => (
                        <li key={warning}>{warning}</li>
                      ))}
                    </ul>
                  }
                />
              ) : null}

              <Table
                rowKey="table"
                size="small"
                columns={comparisonColumns}
                dataSource={inspection.comparisons.filter(
                  (entry) => entry.inBackup > 0 || entry.existing > 0,
                )}
                pagination={false}
                scroll={{ x: 700 }}
              />

              <Radio.Group
                value={mode}
                onChange={(event) => setMode(event.target.value as RestoreMode)}
                aria-label={t('backup.restore.modeLabel')}
              >
                <Radio.Button value="MERGE">{t('backup.restore.mode.MERGE')}</Radio.Button>
                <Radio.Button value="REPLACE">{t('backup.restore.mode.REPLACE')}</Radio.Button>
              </Radio.Group>
              <Paragraph type="secondary">
                {mode === 'MERGE' ? t('backup.restore.mergeHelp') : t('backup.restore.replaceHelp')}
              </Paragraph>

              {mode === 'REPLACE' ? (
                <>
                  <Alert
                    type="warning"
                    showIcon
                    icon={<WarningOutlined />}
                    message={t('backup.restore.replaceWarning')}
                  />
                  <Input
                    value={confirmation}
                    onChange={(event) => setConfirmation(event.target.value)}
                    placeholder={t('backup.restore.confirmation', {
                      word: REPLACE_CONFIRMATION,
                    })}
                    aria-label={t('backup.restore.confirmation', { word: REPLACE_CONFIRMATION })}
                    style={{ maxWidth: 420 }}
                  />
                </>
              ) : null}

              <Button
                type="primary"
                danger={mode === 'REPLACE'}
                loading={restoring}
                disabled={!canRestore}
                onClick={() => void handleRestore()}
              >
                {mode === 'REPLACE'
                  ? t('backup.restore.actionReplace')
                  : t('backup.restore.action')}
              </Button>
            </Space>
          ) : null}

          {summary ? (
            <Space direction="vertical" size={12} style={{ width: '100%', marginTop: 16 }}>
              <Alert
                type="success"
                showIcon
                message={t('backup.restore.result', {
                  written: summary.totalWritten,
                  skipped: summary.totalSkipped,
                })}
                description={formatDateTime(summary.restoredAt)}
              />
              <Table
                rowKey="table"
                size="small"
                columns={resultColumns}
                dataSource={summary.tables.filter((entry) => entry.inBackup > 0)}
                pagination={false}
                scroll={{ x: 600 }}
              />
            </Space>
          ) : null}
        </Card>

        <Card style={{ borderRadius: 14 }} title={t('backup.attachments.title')}>
          <Paragraph type="secondary">{t('backup.attachments.description')}</Paragraph>
          <Table
            rowKey="id"
            size="small"
            columns={attachmentColumns}
            dataSource={attachments ?? []}
            loading={attachments === undefined}
            pagination={{ pageSize: 5, showSizeChanger: false }}
            locale={{ emptyText: t('backup.attachments.empty') }}
            scroll={{ x: 700 }}
          />
        </Card>

        <Card style={{ borderRadius: 14 }} title={t('backup.safety.title')}>
          <Alert
            type="warning"
            showIcon
            icon={<WarningOutlined />}
            message={t('backup.safety.storage')}
            description={t('backup.safety.encryption')}
          />
        </Card>
      </Space>
    </>
  );
}
