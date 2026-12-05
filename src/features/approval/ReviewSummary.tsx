import { Card, Descriptions, Space, Table, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useTranslation } from 'react-i18next';
import { useLanguage } from '@/core/i18n/useLanguage';
import { formatDateTime } from '@/core/utils/format';
import { StatusTag } from '@/components/status/StatusTag';
import { getTestDefinition } from '@/domain/calibration/testDefinitions';
import {
  REVIEW_CHECKLIST_ITEMS,
  type ApprovalRecord,
  type CalibrationTestRecord,
} from '@/domain/calibration/types';
import { pickText } from '@/domain/shared/localized';
import { isTechnicalReview } from './approvalFormat';

const { Text } = Typography;

export interface ReviewSummaryProps {
  record: ApprovalRecord;
  tests: CalibrationTestRecord[];
}

/** Read-only view of a technical review recorded at step 9. */
export function ReviewSummary({ record, tests }: ReviewSummaryProps) {
  const { t } = useTranslation();
  const lang = useLanguage();
  const review = isTechnicalReview(record.details) ? record.details : null;

  const columns: ColumnsType<CalibrationTestRecord> = [
    {
      title: t('common.test'),
      key: 'test',
      render: (_, test) => (
        <Space direction="vertical" size={0}>
          <Text strong>{test.testCode}</Text>
          <Text type="secondary">{pickText(getTestDefinition(test.testCode).name, lang)}</Text>
        </Space>
      ),
    },
    {
      title: t('approval.review.testNotes'),
      key: 'note',
      render: (_, test) => review?.testNotes[test.testCode] || '—',
    },
  ];

  return (
    <Card size="small" title={t('approval.review.summary')}>
      <Space direction="vertical" size={12} style={{ width: '100%' }}>
        <Descriptions column={{ xs: 1, sm: 2 }} size="small" bordered>
          <Descriptions.Item label={t('approval.review.reviewedBy')}>
            {record.actorName} · {t(`roles.${record.actorRole}`)}
          </Descriptions.Item>
          <Descriptions.Item label={t('approval.review.reviewedAt')}>
            {formatDateTime(record.timestamp)}
          </Descriptions.Item>
          <Descriptions.Item label={t('approval.review.checklist.title')} span={2}>
            <Space wrap>
              {REVIEW_CHECKLIST_ITEMS.map((item) => (
                <StatusTag
                  key={item}
                  tone={review?.checklist[item] ? 'success' : 'neutral'}
                  label={t(`approval.review.checklist.${item}`)}
                />
              ))}
            </Space>
          </Descriptions.Item>
          <Descriptions.Item label={t('approval.review.overallAssessment')} span={2}>
            {review?.overallAssessment ?? '—'}
          </Descriptions.Item>
          <Descriptions.Item label={t('approval.review.openDeviations')} span={2}>
            {review?.openDeviations || '—'}
          </Descriptions.Item>
        </Descriptions>
        <Table
          rowKey="id"
          size="small"
          columns={columns}
          dataSource={tests}
          pagination={false}
          scroll={{ x: 480 }}
        />
      </Space>
    </Card>
  );
}
