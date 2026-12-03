import { Button, Space, Table, Tooltip, Typography, type TableColumnsType } from 'antd';
import { EditOutlined, EyeOutlined, SafetyCertificateOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { CriterionStatusTag, OriginTag } from '@/components/status/DomainTags';
import { useLanguage } from '@/core/i18n/useLanguage';
import { pickText } from '@/domain/shared/localized';
import { getTestDefinition } from '@/domain/calibration/testDefinitions';
import type { AcceptanceCriterion } from '@/domain/criteria/types';
import { formatCriterionLimit } from './criteriaFormat';

const { Text } = Typography;

export interface CriteriaTableProps {
  criteria: AcceptanceCriterion[];
  loading: boolean;
  canConfigure: boolean;
  canApprove: boolean;
  onSelect: (criterion: AcceptanceCriterion) => void;
  onRevise: (criterion: AcceptanceCriterion) => void;
  onApprove: (criterion: AcceptanceCriterion) => void;
}

export function CriteriaTable({
  criteria,
  loading,
  canConfigure,
  canApprove,
  onSelect,
  onRevise,
  onApprove,
}: CriteriaTableProps) {
  const { t } = useTranslation();
  const lang = useLanguage();

  const columns: TableColumnsType<AcceptanceCriterion> = [
    {
      title: t('common.code'),
      dataIndex: 'code',
      key: 'code',
      fixed: 'left',
      width: 230,
      render: (code: string, criterion) => (
        <Space direction="vertical" size={2}>
          <Text code className="wrap-anywhere">
            {code}
          </Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {t('criteria.revision', { revision: criterion.revision })}
          </Text>
        </Space>
      ),
    },
    {
      title: t('common.test'),
      dataIndex: 'testCode',
      key: 'testCode',
      width: 190,
      render: (testCode: AcceptanceCriterion['testCode']) => (
        <Space direction="vertical" size={0}>
          <Text strong>{testCode}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {pickText(getTestDefinition(testCode).name, lang)}
          </Text>
        </Space>
      ),
    },
    {
      title: t('common.parameter'),
      dataIndex: 'parameter',
      key: 'parameter',
      width: 240,
      render: (parameter: AcceptanceCriterion['parameter'], criterion) => (
        <Tooltip title={pickText(criterion.description, lang)}>
          <Text>{pickText(parameter, lang)}</Text>
        </Tooltip>
      ),
    },
    {
      title: t('common.limit'),
      key: 'limit',
      width: 150,
      render: (_, criterion) => (
        <Text strong className="tabular-nums">
          {formatCriterionLimit(criterion, lang, t)}
        </Text>
      ),
    },
    {
      title: t('common.scope'),
      dataIndex: 'scope',
      key: 'scope',
      width: 150,
      render: (scope: AcceptanceCriterion['scope']) => t(`criteria.scope.${scope}`),
    },
    {
      title: t('common.source'),
      key: 'source',
      width: 220,
      render: (_, criterion) => (
        <Tooltip
          title={
            <div>
              <div>{criterion.sourceDocumentTitle}</div>
              <div style={{ opacity: 0.8 }}>
                {t('common.revision')}: {criterion.sourceRevision}
              </div>
            </div>
          }
        >
          <Space direction="vertical" size={0}>
            <Text className="wrap-anywhere">{criterion.sourceDocumentCode}</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {t('criteria.pagesValue', { pages: criterion.sourcePages })}
              {criterion.sourceSection ? ` · ${criterion.sourceSection}` : ''}
            </Text>
          </Space>
        </Tooltip>
      ),
    },
    {
      title: t('common.method'),
      key: 'method',
      width: 170,
      render: (_, criterion) => (
        <Space direction="vertical" size={0}>
          <Text className="wrap-anywhere">{criterion.methodCode}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {t('criteria.versionValue', { version: criterion.methodVersion })}
          </Text>
        </Space>
      ),
    },
    {
      title: t('common.origin'),
      dataIndex: 'origin',
      key: 'origin',
      width: 200,
      render: (origin: AcceptanceCriterion['origin']) => <OriginTag origin={origin} />,
    },
    {
      title: t('common.approval'),
      dataIndex: 'approvalStatus',
      key: 'approvalStatus',
      width: 230,
      render: (status: AcceptanceCriterion['approvalStatus'], criterion) => (
        <Tooltip
          title={
            status === 'APPROVED'
              ? `${t('common.approvedBy')}: ${criterion.approvedByName ?? '—'}`
              : t(`criteria.statusHelp.${status}`)
          }
        >
          <span>
            <CriterionStatusTag status={status} />
          </span>
        </Tooltip>
      ),
    },
    {
      title: t('common.actions'),
      key: 'actions',
      fixed: 'right',
      width: 170,
      render: (_, criterion) => (
        <Space size={4}>
          <Tooltip title={t('common.view')}>
            <Button
              type="text"
              icon={<EyeOutlined />}
              onClick={() => onSelect(criterion)}
              aria-label={t('common.view')}
            />
          </Tooltip>
          <Tooltip
            title={canConfigure ? t('criteria.actions.revise') : t('criteria.permission.configure')}
          >
            <span>
              <Button
                type="text"
                icon={<EditOutlined />}
                disabled={!canConfigure || criterion.approvalStatus === 'SUPERSEDED'}
                onClick={() => onRevise(criterion)}
                aria-label={t('criteria.actions.revise')}
              />
            </span>
          </Tooltip>
          <Tooltip
            title={canApprove ? t('criteria.actions.approve') : t('criteria.permission.approve')}
          >
            <span>
              <Button
                type="text"
                icon={<SafetyCertificateOutlined />}
                disabled={!canApprove || criterion.approvalStatus !== 'PENDING_TECHNICAL_APPROVAL'}
                onClick={() => onApprove(criterion)}
                aria-label={t('criteria.actions.approve')}
              />
            </span>
          </Tooltip>
        </Space>
      ),
    },
  ];

  return (
    <Table<AcceptanceCriterion>
      rowKey="id"
      columns={columns}
      dataSource={criteria}
      loading={loading}
      size="middle"
      scroll={{ x: 1750 }}
      pagination={{
        pageSize: 10,
        showSizeChanger: true,
        pageSizeOptions: ['10', '20', '50'],
        showTotal: (total) => t('common.totalCount', { total, count: total }),
      }}
      onRow={(criterion) => ({
        onDoubleClick: () => onSelect(criterion),
        style: { cursor: 'pointer' },
      })}
    />
  );
}
