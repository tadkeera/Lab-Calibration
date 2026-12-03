import { Timeline, Typography } from 'antd';
import { CheckCircleFilled, ClockCircleFilled, MinusCircleOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { CURRENT_STAGE, TOTAL_STAGES } from '@/app/navigation';
import { STAGES } from '@/app/roadmap';

const { Text } = Typography;

/** Shows the delivery stages and which one the current release implements. */
export function RoadmapCard() {
  const { t } = useTranslation();

  return (
    <Timeline
      items={STAGES.map((entry) => {
        const delivered = entry.stage < CURRENT_STAGE;
        const current = entry.stage === CURRENT_STAGE;
        return {
          key: entry.stage,
          color: delivered ? 'green' : current ? 'blue' : 'gray',
          dot: delivered ? (
            <CheckCircleFilled style={{ color: '#2e7d32', fontSize: 16 }} />
          ) : current ? (
            <ClockCircleFilled style={{ color: '#2f6f6b', fontSize: 16 }} />
          ) : (
            <MinusCircleOutlined style={{ color: '#8793ab', fontSize: 16 }} />
          ),
          children: (
            <div>
              <Text strong>{t(`roadmap.stage${entry.stage}.title`)}</Text>{' '}
              <Text type="secondary" style={{ fontSize: 12 }}>
                ({t('roadmap.phases', { phases: entry.phases })})
              </Text>
              <div>
                <Text type="secondary" style={{ fontSize: 13 }}>
                  {t(`roadmap.stage${entry.stage}.summary`)}
                </Text>
              </div>
              <Text
                type={delivered ? 'success' : current ? undefined : 'secondary'}
                style={{ fontSize: 12, fontWeight: 600 }}
              >
                {delivered
                  ? t('roadmap.status.delivered')
                  : current
                    ? t('roadmap.status.current', { stage: CURRENT_STAGE, total: TOTAL_STAGES })
                    : t('roadmap.status.planned')}
              </Text>
            </div>
          ),
        };
      })}
    />
  );
}
