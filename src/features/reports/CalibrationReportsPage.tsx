import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  App,
  Button,
  Card,
  Descriptions,
  Modal,
  Progress,
  Result,
  Space,
  Spin,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  ArrowLeftOutlined,
  EyeOutlined,
  FilePdfOutlined,
  PrinterOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { useLocalUser } from '@/app/providers/LocalUserProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  ApprovalStatusTag,
  OverallStatusTag,
  SessionStatusTag,
} from '@/components/status/DomainTags';
import { nowIso } from '@/core/services/clock';
import { downloadBlob } from '@/core/utils/download';
import { formatDate, formatDateTime } from '@/core/utils/format';
import { useLanguage } from '@/core/i18n/useLanguage';
import type { CalibrationSession } from '@/domain/calibration/types';
import { reportRepository } from '@/domain/reports/reportRepository';
import { recordDigest, reportService } from '@/domain/reports/reportService';
import {
  canGenerateCertificate,
  canGenerateReport,
  certificateNumber,
  reportNumber,
  type ReportData,
  type ReportKind,
} from '@/domain/reports/types';
import { toErrorMessage } from '@/domain/shared/errors';
import { hasPermission } from '@/domain/shared/requirePermission';
import { useDevicesById, useSessions } from '@/features/calibration-records/useSessionData';
import { CONTENT_WIDTH_PX } from './layout';
import { renderSheetsToPdf, type PdfProgress } from './pdfExport';
import { qrSvgDataUrl } from './qrImage';
import { buildDocument, documentMeta, type DocumentInput } from './reportDocument';
import { ReportPageView } from './ReportPageView';
import { SessionExportPanel } from './SessionExportPanel';
import { useGraphImages } from './graphImages';

const { Text, Paragraph } = Typography;

/** Pixel size of a graph image inside a page. */
const GRAPH_WIDTH_PX = CONTENT_WIDTH_PX - 16;
const GRAPH_HEIGHT_PX = 236;
const GRAPH_PIXEL_RATIO = 3;

interface LoadedRecord {
  data: ReportData;
  digest: string | null;
  generatedAt: string;
}

function ReportsList({ onOpen }: { onOpen: (sessionId: string, kind: ReportKind) => void }) {
  const { t } = useTranslation();
  const sessions = useSessions();
  const devices = useDevicesById();
  const rows = useMemo(
    () => (sessions ?? []).filter((session) => canGenerateReport(session)),
    [sessions],
  );

  const columns: ColumnsType<CalibrationSession> = useMemo(
    () => [
      {
        title: t('sessions.fields.calibrationId'),
        dataIndex: 'calibrationId',
        key: 'calibrationId',
      },
      {
        title: t('sessions.fields.instrument'),
        key: 'instrument',
        render: (_, session) => {
          const device = devices?.get(session.deviceId);
          return device ? `${device.name} · ${device.manufacturer}` : '—';
        },
      },
      {
        title: t('sessions.fields.date'),
        dataIndex: 'calibrationDate',
        key: 'date',
        render: (value: string) => formatDate(value),
      },
      {
        title: t('common.revision'),
        dataIndex: 'revision',
        key: 'revision',
        align: 'end',
      },
      {
        title: t('sessions.fields.status'),
        key: 'status',
        render: (_, session) => (
          <Space wrap>
            <SessionStatusTag status={session.status} />
            <ApprovalStatusTag status={session.approvalStatus} />
            <OverallStatusTag status={session.overallStatus} />
          </Space>
        ),
      },
      {
        title: t('reports.list.reportNumber'),
        key: 'reportNumber',
        render: (_, session) => <Text code>{reportNumber(session)}</Text>,
      },
      {
        title: t('reports.list.certificateNumber'),
        key: 'certificateNumber',
        render: (_, session) =>
          canGenerateCertificate(session) ? (
            <Text code>{certificateNumber(session)}</Text>
          ) : (
            <Text type="secondary">{t('reports.list.noCertificate')}</Text>
          ),
      },
      {
        title: t('common.actions'),
        key: 'actions',
        render: (_, session) => (
          <Space wrap>
            <Button icon={<FilePdfOutlined />} onClick={() => onOpen(session.id, 'REPORT')}>
              {t('reports.list.openReport')}
            </Button>
            <Button
              type="primary"
              icon={<SafetyCertificateOutlined />}
              disabled={!canGenerateCertificate(session)}
              onClick={() => onOpen(session.id, 'CERTIFICATE')}
            >
              {t('reports.list.openCertificate')}
            </Button>
          </Space>
        ),
      },
    ],
    [t, devices, onOpen],
  );

  return (
    <>
      <PageHeader
        icon={<FilePdfOutlined />}
        title={t('nav.calibrationReports')}
        subtitle={t('reports.subtitle')}
      />
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message={t('reports.list.certificateRule')}
      />
      <Card style={{ borderRadius: 14 }}>
        <Table
          rowKey="id"
          columns={columns}
          dataSource={rows}
          loading={sessions === undefined}
          pagination={{ pageSize: 10, showSizeChanger: false }}
          locale={{ emptyText: t('reports.list.empty') }}
          scroll={{ x: 1100 }}
        />
      </Card>
    </>
  );
}

interface WorkspaceProps {
  sessionId: string;
  kind: ReportKind;
  onBack: () => void;
}

function ReportWorkspace({ sessionId, kind, onBack }: WorkspaceProps) {
  const { t } = useTranslation();
  const lang = useLanguage();
  const { message } = App.useApp();
  const { actor } = useLocalUser();
  const allowed = hasPermission(actor, 'report:generate');

  const [record, setRecord] = useState<LoadedRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [qrImage, setQrImage] = useState<string | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [sheets, setSheets] = useState<HTMLDivElement | null>(null);
  const [progress, setProgress] = useState<PdfProgress | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  previewUrlRef.current = previewUrl;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setRecord(null);
    void (async () => {
      try {
        const data = await reportRepository.load(sessionId);
        const digest = await recordDigest(data);
        if (!cancelled) setRecord({ data, digest, generatedAt: nowIso() });
      } catch (cause) {
        if (!cancelled) setError(toErrorMessage(cause));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  const graphs = record?.data.graphs ?? [];
  const graphImages = useGraphImages(graphs, {
    lang,
    width: GRAPH_WIDTH_PX,
    height: GRAPH_HEIGHT_PX,
    pixelRatio: GRAPH_PIXEL_RATIO,
  });

  const input = useMemo<DocumentInput | null>(() => {
    if (!record) return null;
    return {
      data: record.data,
      kind,
      lang,
      t,
      digest: record.digest,
      generatedAt: record.generatedAt,
      generatedBy: actor?.userName ?? '—',
      graphImages,
      qrImage,
    };
  }, [record, kind, lang, t, actor, graphImages, qrImage]);

  const meta = useMemo(() => (input ? documentMeta(input) : null), [input]);
  const blocks = useMemo(() => (input ? buildDocument(input) : []), [input]);

  useEffect(() => {
    let cancelled = false;
    if (!meta || kind !== 'CERTIFICATE') {
      setQrImage(null);
      return () => {
        cancelled = true;
      };
    }
    void qrSvgDataUrl(meta.qrPayload).then((url) => {
      if (!cancelled) setQrImage(url);
    });
    return () => {
      cancelled = true;
    };
  }, [meta, kind]);

  // The object URL of the preview is released when it is replaced or on unmount.
  useEffect(
    () => () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    },
    [],
  );

  const eligible =
    record !== null &&
    (kind === 'CERTIFICATE'
      ? canGenerateCertificate(record.data.session)
      : canGenerateReport(record.data.session));

  const recordGeneration = useCallback(
    async (format: 'PDF' | 'PRINT') => {
      if (!record || !actor) return;
      try {
        await reportService.recordGeneration(
          {
            sessionId,
            kind,
            format,
            digest: record.digest,
            pageCount,
          },
          actor,
        );
      } catch (cause) {
        void message.error(`${t('reports.messages.auditFailed')}: ${toErrorMessage(cause)}`);
      }
    },
    [record, actor, sessionId, kind, pageCount, message, t],
  );

  const producePdf = useCallback(async (): Promise<Blob | null> => {
    if (!sheets || !meta) return null;
    setProgress({ page: 0, total: pageCount });
    try {
      return await renderSheetsToPdf(sheets, {
        scale: 2,
        onProgress: setProgress,
        title: `${meta.title} ${meta.number}`,
        subject: meta.sessionLabel,
        author: actor?.userName ?? '',
      });
    } catch (cause) {
      void message.error(`${t('reports.messages.pdfFailed')}: ${toErrorMessage(cause)}`);
      return null;
    } finally {
      setProgress(null);
    }
  }, [sheets, meta, pageCount, actor, message, t]);

  const handlePreview = async () => {
    const blob = await producePdf();
    if (!blob) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(blob));
    await recordGeneration('PDF');
  };

  const handleDownload = async () => {
    const blob = await producePdf();
    if (!blob || !meta) return;
    const started = downloadBlob(`${meta.number}.pdf`, blob);
    if (started) {
      void message.success(t('reports.messages.downloaded', { file: `${meta.number}.pdf` }));
    } else {
      void message.error(t('reports.messages.pdfFailed'));
    }
    await recordGeneration('PDF');
  };

  const handlePrint = async () => {
    await recordGeneration('PRINT');
    if (typeof window.print !== 'function') {
      void message.error(t('reports.messages.printUnavailable'));
      return;
    }
    window.print();
  };

  const busy = progress !== null;
  const canProduce = allowed && eligible && sheets !== null && pageCount > 0 && !busy;

  return (
    <>
      <PageHeader
        icon={kind === 'CERTIFICATE' ? <SafetyCertificateOutlined /> : <FilePdfOutlined />}
        title={meta ? `${meta.title} · ${meta.number}` : t('nav.calibrationReports')}
        subtitle={t('reports.workspace.subtitle')}
        extra={
          <Button icon={<ArrowLeftOutlined />} onClick={onBack}>
            {t('reports.workspace.back')}
          </Button>
        }
      />

      {!allowed ? (
        <Alert
          type="warning"
          showIcon
          message={t('reports.permission')}
          style={{ marginBottom: 16 }}
        />
      ) : null}

      {loading ? (
        <Card style={{ borderRadius: 14, marginBottom: 16 }}>
          <Spin /> <Text type="secondary">{t('reports.workspace.loading')}</Text>
        </Card>
      ) : null}

      {error ? (
        <Result
          status="error"
          title={t('reports.workspace.loadFailed')}
          subTitle={error}
          extra={
            <Button onClick={onBack} icon={<ArrowLeftOutlined />}>
              {t('reports.workspace.back')}
            </Button>
          }
        />
      ) : null}

      {record && !eligible ? (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message={
            kind === 'CERTIFICATE'
              ? t('reports.workspace.certificateNotAllowed')
              : t('reports.workspace.reportNotAllowed')
          }
        />
      ) : null}

      {record && meta && eligible ? (
        <>
          <Card style={{ borderRadius: 14, marginBottom: 16 }}>
            <Space direction="vertical" size={12} style={{ width: '100%' }}>
              <Space wrap>
                <Button
                  icon={<EyeOutlined />}
                  disabled={!canProduce}
                  onClick={() => void handlePreview()}
                >
                  {t('reports.actions.preview')}
                </Button>
                <Button
                  type="primary"
                  icon={<FilePdfOutlined />}
                  disabled={!canProduce}
                  onClick={() => void handleDownload()}
                >
                  {t('reports.actions.download')}
                </Button>
                <Button
                  icon={<PrinterOutlined />}
                  disabled={!canProduce}
                  onClick={() => void handlePrint()}
                >
                  {kind === 'CERTIFICATE'
                    ? t('reports.actions.printCertificate')
                    : t('reports.actions.printReport')}
                </Button>
                <Tag color="blue">{t('reports.workspace.pages', { total: pageCount })}</Tag>
              </Space>

              {progress ? (
                <Progress
                  percent={
                    progress.total > 0 ? Math.round((progress.page / progress.total) * 100) : 0
                  }
                  format={() =>
                    t('reports.workspace.progress', { page: progress.page, total: progress.total })
                  }
                />
              ) : null}

              <Descriptions size="small" bordered column={{ xs: 1, md: 2 }}>
                <Descriptions.Item label={t('reports.document.fields.number')}>
                  <Text code>{meta.number}</Text>
                </Descriptions.Item>
                <Descriptions.Item label={t('reports.document.fields.session')}>
                  <Text code>{meta.sessionLabel}</Text>
                </Descriptions.Item>
                <Descriptions.Item label={t('common.revision')}>{meta.revision}</Descriptions.Item>
                <Descriptions.Item label={t('reports.document.fields.generatedAt')}>
                  {formatDateTime(record.generatedAt)}
                </Descriptions.Item>
                <Descriptions.Item label={t('reports.document.fields.digest')} span={2}>
                  <Text code style={{ wordBreak: 'break-all' }}>
                    {record.digest ?? '—'}
                  </Text>
                </Descriptions.Item>
              </Descriptions>

              <Paragraph type="secondary" style={{ marginBottom: 0 }}>
                {t('reports.notices.pdfImage')}
              </Paragraph>
              <Paragraph type="secondary" style={{ marginBottom: 0 }}>
                {t('reports.document.notices.signature')}
              </Paragraph>
            </Space>
          </Card>

          <SessionExportPanel sessionId={sessionId} />

          <div style={{ background: '#e9edf2', borderRadius: 14, padding: 16 }}>
            <ReportPageView
              blocks={blocks}
              meta={meta}
              onPagesChange={setPageCount}
              onSheetsReady={setSheets}
            />
          </div>
        </>
      ) : null}

      <Modal
        open={previewUrl !== null}
        title={meta ? `${meta.title} · ${meta.number}` : t('reports.actions.preview')}
        onCancel={() => {
          if (previewUrl) URL.revokeObjectURL(previewUrl);
          setPreviewUrl(null);
        }}
        footer={[
          <Button
            key="download"
            type="primary"
            icon={<FilePdfOutlined />}
            onClick={() => void handleDownload()}
          >
            {t('reports.actions.download')}
          </Button>,
          <Button
            key="close"
            onClick={() => {
              if (previewUrl) URL.revokeObjectURL(previewUrl);
              setPreviewUrl(null);
            }}
          >
            {t('common.close')}
          </Button>,
        ]}
        width="min(1100px, 94vw)"
        styles={{ body: { height: '78vh', padding: 0 } }}
        destroyOnHidden
      >
        {previewUrl ? (
          <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
            <iframe
              src={previewUrl}
              title={meta ? `${meta.title} ${meta.number}` : 'PDF'}
              style={{ flex: 1, minHeight: 0, width: '100%', border: 0 }}
            />
            <Text type="secondary" style={{ padding: '6px 16px', fontSize: 12 }}>
              {t('reports.notices.previewHint')}
            </Text>
          </div>
        ) : null}
      </Modal>
    </>
  );
}

/**
 * Calibration Reports (master prompt, section 27): the calibration report of every
 * calculated session and the calibration certificate of every approved session with
 * an official decision, with PDF preview, PDF download, certificate printing and the
 * per-session data exports.
 */
export function CalibrationReportsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const sessionId = searchParams.get('session');
  const kind: ReportKind = searchParams.get('kind') === 'CERTIFICATE' ? 'CERTIFICATE' : 'REPORT';
  const open = useCallback(
    (id: string, documentKind: ReportKind) => {
      setSearchParams({ session: id, kind: documentKind });
    },
    [setSearchParams],
  );
  const back = useCallback(() => setSearchParams({}), [setSearchParams]);

  if (!sessionId) return <ReportsList onOpen={open} />;
  return <ReportWorkspace sessionId={sessionId} kind={kind} onBack={back} />;
}
