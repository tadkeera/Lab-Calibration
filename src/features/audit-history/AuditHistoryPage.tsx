import { useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Col,
  DatePicker,
  Input,
  Row,
  Select,
  Space,
  Table,
  Typography,
  type TableColumnsType,
} from 'antd';
import { HistoryOutlined, ReloadOutlined } from '@ant-design/icons';
import { useLiveQuery } from 'dexie-react-hooks';
import type { Dayjs } from 'dayjs';
import { useTranslation } from 'react-i18next';
import { useLocalUser } from '@/app/providers/LocalUserProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatusTag } from '@/components/status/StatusTag';
import { formatDateTime } from '@/core/utils/format';
import { listAuditEvents } from '@/domain/audit/auditService';
import {
  AUDIT_ACTIONS,
  AUDIT_ENTITIES,
  type AuditEvent,
  type AuditEventFilter,
} from '@/domain/audit/types';
import { hasPermission } from '@/domain/shared/requirePermission';

const { Text } = Typography;

function JsonBlock({ label, value }: { label: string; value: unknown }) {
  if (value === null || value === undefined) return null;
  return (
    <div style={{ minWidth: 0 }}>
      <Text type="secondary" style={{ fontSize: 12 }}>
        {label}
      </Text>
      <pre
        style={{
          maxHeight: 320,
          margin: '4px 0 0',
          padding: 10,
          overflow: 'auto',
          fontSize: 12,
          background: 'rgba(14, 20, 36, 0.05)',
          borderRadius: 8,
        }}
      >
        {JSON.stringify(value, null, 2)}
      </pre>
    </div>
  );
}

export function AuditHistoryPage() {
  const { t } = useTranslation();
  const { actor } = useLocalUser();
  const canView = hasPermission(actor, 'audit:view');

  const [search, setSearch] = useState('');
  const [entity, setEntity] = useState<AuditEventFilter['entity']>();
  const [action, setAction] = useState<AuditEventFilter['action']>();
  const [range, setRange] = useState<[Dayjs | null, Dayjs | null] | null>(null);

  const filter = useMemo<AuditEventFilter>(
    () => ({
      search: search.trim() || undefined,
      entity,
      action,
      from: range?.[0] ? range[0].startOf('day').toISOString() : undefined,
      to: range?.[1] ? range[1].endOf('day').toISOString() : undefined,
    }),
    [search, entity, action, range],
  );

  const events = useLiveQuery(
    () => (canView ? listAuditEvents(filter) : Promise.resolve([])),
    [canView, filter],
    undefined,
  );

  const columns: TableColumnsType<AuditEvent> = [
    {
      title: t('audit.columns.timestamp'),
      dataIndex: 'timestamp',
      key: 'timestamp',
      width: 170,
      render: (timestamp: string) => (
        <span className="tabular-nums">{formatDateTime(timestamp)}</span>
      ),
    },
    {
      title: t('audit.columns.user'),
      key: 'user',
      width: 220,
      render: (_, event) => (
        <Space direction="vertical" size={0}>
          <Text strong>{event.userName}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {t(`roles.${event.userRole}`)}
          </Text>
        </Space>
      ),
    },
    {
      title: t('audit.columns.action'),
      dataIndex: 'action',
      key: 'action',
      width: 190,
      render: (value: AuditEvent['action']) => (
        <StatusTag tone="info" label={t(`audit.actions.${value}`)} />
      ),
    },
    {
      title: t('audit.columns.entity'),
      dataIndex: 'entity',
      key: 'entity',
      width: 190,
      render: (value: AuditEvent['entity']) => t(`audit.entities.${value}`),
    },
    {
      title: t('audit.columns.entityId'),
      dataIndex: 'entityId',
      key: 'entityId',
      width: 260,
      render: (value: string) => <Text className="wrap-anywhere">{value}</Text>,
    },
    {
      title: t('audit.columns.reason'),
      dataIndex: 'reason',
      key: 'reason',
      render: (value: string | null) => value ?? <Text type="secondary">—</Text>,
    },
  ];

  return (
    <>
      <PageHeader
        icon={<HistoryOutlined />}
        title={t('audit.title')}
        subtitle={t('audit.subtitle')}
        extra={
          <Button
            icon={<ReloadOutlined />}
            onClick={() => {
              setSearch('');
              setEntity(undefined);
              setAction(undefined);
              setRange(null);
            }}
          >
            {t('common.resetFilters')}
          </Button>
        }
      />

      <Alert
        type="warning"
        showIcon
        style={{ marginBottom: 16 }}
        message={t('audit.limitationsTitle')}
        description={t('audit.limitationsDescription')}
      />

      {!canView ? (
        <Alert type="error" showIcon message={t('audit.permission')} />
      ) : (
        <Card style={{ borderRadius: 14 }}>
          <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
            <Col xs={24} md={8}>
              <Input.Search
                allowClear
                placeholder={t('audit.filters.searchPlaceholder')}
                aria-label={t('audit.filters.searchPlaceholder')}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </Col>
            <Col xs={12} md={5}>
              <label className="visually-hidden" htmlFor="audit-filter-entity">
                {t('audit.columns.entity')}
              </label>
              <Select
                id="audit-filter-entity"
                allowClear
                style={{ width: '100%' }}
                placeholder={t('audit.columns.entity')}
                value={entity}
                onChange={setEntity}
                options={AUDIT_ENTITIES.map((value) => ({
                  value,
                  label: t(`audit.entities.${value}`),
                }))}
              />
            </Col>
            <Col xs={12} md={5}>
              <label className="visually-hidden" htmlFor="audit-filter-action">
                {t('audit.columns.action')}
              </label>
              <Select
                id="audit-filter-action"
                allowClear
                style={{ width: '100%' }}
                placeholder={t('audit.columns.action')}
                value={action}
                onChange={setAction}
                options={AUDIT_ACTIONS.map((value) => ({
                  value,
                  label: t(`audit.actions.${value}`),
                }))}
              />
            </Col>
            <Col xs={24} md={6}>
              <DatePicker.RangePicker
                style={{ width: '100%' }}
                value={range}
                onChange={(value) => setRange(value)}
              />
            </Col>
          </Row>

          <Table<AuditEvent>
            rowKey="id"
            columns={columns}
            dataSource={events ?? []}
            loading={events === undefined}
            scroll={{ x: 1200 }}
            size="middle"
            pagination={{
              pageSize: 20,
              showSizeChanger: true,
              pageSizeOptions: ['20', '50', '100'],
              showTotal: (total) => t('common.totalCount', { total, count: total }),
            }}
            expandable={{
              rowExpandable: (event) => event.previousValue !== null || event.newValue !== null,
              expandedRowRender: (event) => (
                <Row gutter={16}>
                  <Col xs={24} lg={12}>
                    <JsonBlock label={t('audit.columns.previous')} value={event.previousValue} />
                  </Col>
                  <Col xs={24} lg={12}>
                    <JsonBlock label={t('audit.columns.new')} value={event.newValue} />
                  </Col>
                </Row>
              ),
            }}
          />
        </Card>
      )}
    </>
  );
}
