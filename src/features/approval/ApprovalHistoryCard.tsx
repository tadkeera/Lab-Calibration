import { Card, Empty, Space, Timeline, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { StatusTag } from '@/components/status/StatusTag';
import { formatDateTime } from '@/core/utils/format';
import type { ApprovalRecord } from '@/domain/calibration/types';
import styles from './Approval.module.css';
import { actionTone, isSubmission, isTechnicalReview } from './approvalFormat';

const { Text } = Typography;

export interface ApprovalHistoryCardProps {
  records: readonly ApprovalRecord[] | undefined;
}

/**
 * Approval history of a session. Records are append-only: a correction adds a new
 * revision and new records; earlier entries are never changed.
 */
export function ApprovalHistoryCard({ records }: ApprovalHistoryCardProps) {
  const { t } = useTranslation();

  return (
    <Card size="small" title={t('approval.history.title')}>
      {!records || records.length === 0 ? (
        <Empty description={t('approval.history.empty')} image={Empty.PRESENTED_IMAGE_SIMPLE} />
      ) : (
        <Timeline
          items={records.map((record) => ({
            key: record.id,
            color:
              record.action === 'APPROVE'
                ? 'green'
                : record.action === 'REJECT'
                  ? 'red'
                  : record.action === 'REQUEST_CORRECTION'
                    ? 'orange'
                    : 'blue',
            children: (
              <Space direction="vertical" size={4}>
                <Space wrap>
                  <StatusTag
                    tone={actionTone(record.action)}
                    label={t(`approval.actions.${record.action}`)}
                  />
                  <Text>{formatDateTime(record.timestamp)}</Text>
                  <Text type="secondary">
                    {t('approval.history.revision', { revision: record.sessionRevision })}
                  </Text>
                </Space>
                <Text type="secondary">
                  {t('approval.history.by', {
                    name: record.actorName,
                    role: t(`roles.${record.actorRole}`),
                  })}
                </Text>
                {record.reason ? <Text className={styles.historyItem}>{record.reason}</Text> : null}
                {isSubmission(record.details) ? (
                  <Space direction="vertical" size={2}>
                    <Text type="secondary">
                      {t('approval.history.archive')}:{' '}
                      {record.details.rawDataArchiveLocation || '—'}
                    </Text>
                    <Text type="secondary">
                      {t('approval.history.attachments')}:{' '}
                      {record.details.attachmentReferences || '—'}
                    </Text>
                    {record.details.technicalRemarks ? (
                      <Text type="secondary">
                        {t('approval.history.remarks')}: {record.details.technicalRemarks}
                      </Text>
                    ) : null}
                    {record.details.deviations ? (
                      <Text type="secondary">
                        {t('approval.history.deviations')}: {record.details.deviations}
                      </Text>
                    ) : null}
                  </Space>
                ) : null}
                {isTechnicalReview(record.details) ? (
                  <Space direction="vertical" size={2}>
                    <Text type="secondary">
                      {t('approval.history.assessment')}: {record.details.overallAssessment}
                    </Text>
                    {record.details.openDeviations ? (
                      <Text type="secondary">
                        {t('approval.history.openDeviations')}: {record.details.openDeviations}
                      </Text>
                    ) : null}
                  </Space>
                ) : null}
              </Space>
            ),
          }))}
        />
      )}
    </Card>
  );
}
