import { useMemo, useState } from 'react';
import { Button, Card, Col, Drawer, Row, Space, Statistic, Table, Tabs, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { AuditOutlined, EyeOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  ApprovalStatusTag,
  OverallStatusTag,
  SessionStatusTag,
} from '@/components/status/DomainTags';
import { formatDate, formatDateTime } from '@/core/utils/format';
import type { CalibrationSession, SessionStatus } from '@/domain/calibration/types';
import { useDevicesById } from '@/features/calibration-records/useSessionData';
import { SessionDashboard } from './SessionDashboard';
import { useApprovalQueue } from './useApprovalData';

const { Text } = Typography;

type QueueKey = 'awaiting' | 'underReview' | 'correction' | 'decided';

const QUEUE_STATUSES: Record<QueueKey, readonly SessionStatus[]> = {
  awaiting: ['SUBMITTED'],
  underReview: ['UNDER_REVIEW'],
  correction: ['CORRECTION_REQUESTED'],
  decided: ['APPROVED', 'REJECTED'],
};

/** Workflow step to open for a session of the queue. */
function stepFor(status: SessionStatus): number {
  return status === 'UNDER_REVIEW' ? 10 : 9;
}

/**
 * Approval Center: the calibrations that are waiting for a technical review or a
 * decision, the corrections in progress and the decided records.
 */
export function ApprovalCenterPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const sessions = useApprovalQueue();
  const devices = useDevicesById();
  const [previewId, setPreviewId] = useState<string | null>(null);
  const previewSession = sessions?.find((session) => session.id === previewId) ?? null;

  const queues = useMemo(() => {
    const list = sessions ?? [];
    return {
      awaiting: list.filter((session) => QUEUE_STATUSES.awaiting.includes(session.status)),
      underReview: list.filter((session) => QUEUE_STATUSES.underReview.includes(session.status)),
      correction: list.filter((session) => QUEUE_STATUSES.correction.includes(session.status)),
      decided: list.filter((session) => QUEUE_STATUSES.decided.includes(session.status)),
    };
  }, [sessions]);

  const columns: ColumnsType<CalibrationSession> = useMemo(
    () => [
      {
        title: t('sessions.fields.calibrationId'),
        dataIndex: 'calibrationId',
        key: 'calibrationId',
        render: (value: string, session) => (
          <Button
            type="link"
            style={{ padding: 0 }}
            onClick={() =>
              navigate(`/calibration-records/${session.id}?step=${stepFor(session.status)}`)
            }
          >
            {value}
          </Button>
        ),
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
        title: t('sessions.fields.operator'),
        dataIndex: 'operatorName',
        key: 'operator',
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
        title: t('approval.queue.submitted'),
        key: 'submitted',
        render: (_, session) => (
          <Space direction="vertical" size={0}>
            <Text>{formatDateTime(session.submittedAt)}</Text>
            <Text type="secondary">{session.revision > 1 ? `r${session.revision}` : ''}</Text>
          </Space>
        ),
      },
      {
        title: t('approval.queue.reviewedBy'),
        key: 'reviewedBy',
        render: (_, session) => session.reviewedByName ?? '—',
      },
      {
        title: t('common.actions'),
        key: 'actions',
        render: (_, session) => (
          <Space wrap>
            <Button icon={<EyeOutlined />} onClick={() => setPreviewId(session.id)}>
              {t('approval.queue.preview')}
            </Button>
            <Button
              type="primary"
              onClick={() =>
                navigate(`/calibration-records/${session.id}?step=${stepFor(session.status)}`)
              }
            >
              {t('approval.queue.open')}
            </Button>
          </Space>
        ),
      },
    ],
    [t, navigate, devices],
  );

  const table = (rows: CalibrationSession[]) => (
    <Table
      rowKey="id"
      columns={columns}
      dataSource={rows}
      loading={sessions === undefined}
      pagination={{ pageSize: 10, showSizeChanger: false }}
      locale={{ emptyText: t('approval.queue.empty') }}
      scroll={{ x: 1100 }}
    />
  );

  const stats: { key: QueueKey; label: string }[] = [
    { key: 'awaiting', label: t('approval.queue.awaiting') },
    { key: 'underReview', label: t('approval.queue.underReview') },
    { key: 'correction', label: t('approval.queue.correction') },
    { key: 'decided', label: t('approval.queue.decided') },
  ];

  return (
    <>
      <PageHeader
        icon={<AuditOutlined />}
        title={t('nav.approvalCenter')}
        subtitle={t('approval.subtitle')}
      />

      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        {stats.map((stat) => (
          <Col xs={12} lg={6} key={stat.key}>
            <Card size="small" style={{ borderRadius: 14 }}>
              <Statistic title={stat.label} value={queues[stat.key].length} />
            </Card>
          </Col>
        ))}
      </Row>

      <Card style={{ borderRadius: 14 }}>
        <Tabs
          items={stats.map((stat) => ({
            key: stat.key,
            label: `${stat.label} (${queues[stat.key].length})`,
            children: table(queues[stat.key]),
          }))}
        />
      </Card>

      <Drawer
        open={previewSession !== null}
        onClose={() => setPreviewId(null)}
        width="min(1100px, 100vw)"
        destroyOnHidden
        title={
          previewSession ? `${previewSession.calibrationId} · ${t('approval.dashboard.title')}` : ''
        }
      >
        {previewSession ? <SessionDashboard session={previewSession} /> : null}
      </Drawer>
    </>
  );
}
