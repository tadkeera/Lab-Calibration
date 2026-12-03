import { useMemo } from 'react';
import { Button, Card, Space, Table, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { FileTextOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  ApprovalStatusTag,
  OverallStatusTag,
  SessionStatusTag,
} from '@/components/status/DomainTags';
import { formatDate } from '@/core/utils/format';
import { completedStepCount, WORKFLOW_STEP_COUNT } from '@/domain/calibration/workflow';
import type { CalibrationSession } from '@/domain/calibration/types';
import { useDevicesById, useSessions } from './useSessionData';

const { Text } = Typography;

/** Calibration records: every session with its workflow progress and state. */
export function CalibrationRecordsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const sessions = useSessions();
  const devices = useDevicesById();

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
            onClick={() => navigate(`/calibration-records/${session.id}`)}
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
        title: t('sessions.fields.method'),
        key: 'method',
        render: (_, session) => `${session.methodCode} ${session.methodVersion}`,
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
        title: t('sessions.fields.progress'),
        key: 'progress',
        render: (_, session) => (
          <Text>
            {completedStepCount(session.workflow)} / {WORKFLOW_STEP_COUNT}
          </Text>
        ),
      },
      {
        title: t('common.actions'),
        key: 'actions',
        render: (_, session) => (
          <Button onClick={() => navigate(`/calibration-records/${session.id}`)}>
            {t('sessions.detail.open')}
          </Button>
        ),
      },
    ],
    [t, navigate, devices],
  );

  return (
    <>
      <PageHeader
        icon={<FileTextOutlined />}
        title={t('sessions.title')}
        subtitle={t('sessions.subtitle')}
      />
      <Card style={{ borderRadius: 14 }}>
        <Table
          rowKey="id"
          columns={columns}
          dataSource={sessions ?? []}
          loading={sessions === undefined}
          pagination={{ pageSize: 10, showSizeChanger: false }}
          locale={{ emptyText: t('sessions.empty') }}
          scroll={{ x: 1100 }}
        />
      </Card>
    </>
  );
}
