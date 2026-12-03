import { Timeline, Typography } from 'antd';
import { CheckCircleFilled, MinusCircleOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { CURRENT_STAGE } from '@/app/navigation';
import { STAGES } from '@/app/roadmap';

const { Text } = Typography;

/** Shows the delivery stages and which one the current release implements. */
export function RoadmapCard() {
  const { t } = useTranslation();

  return (
    <Timeline
      items={STAGES.map((entry) => {
        const delivered = entry.stage <= CURRENT_STAGE;
        return {
          key: entry.stage,
          color: delivered ? 'green' : 'gray',
          dot: delivered ? (
            <CheckCircleFilled style={{ color: '#2e7d32', fontSize: 16 }} />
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
                type={delivered ? 'success' : 'secondary'}
                style={{ fontSize: 12, fontWeight: 600 }}
              >
                {t(delivered ? 'roadmap.status.delivered' : 'roadmap.status.planned')}
              </Text>
            </div>
          ),
        };
      })}
    />
  );
}
