import { Card, Tag, Typography } from 'antd';
import { ClockCircleOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { TOTAL_STAGES, findNavItem, isPlanned } from '@/app/navigation';
import { RoadmapCard } from '@/components/data-display/RoadmapCard';
import { PageHeader } from '@/components/layout/PageHeader';

const { Paragraph, Text } = Typography;

export interface PlannedModulePageProps {
  /** Navigation key of the module, e.g. `lab-device`. */
  moduleKey: string;
}

/**
 * Shown for modules that belong to a later delivery stage.
 * It deliberately contains no controls: nothing here pretends to work.
 */
export function PlannedModulePage({ moduleKey }: PlannedModulePageProps) {
  const { t } = useTranslation();
  const item = findNavItem(`/${moduleKey}`);
  const stage = item?.stage ?? TOTAL_STAGES;

  return (
    <>
      <PageHeader
        icon={<ClockCircleOutlined />}
        title={item ? t(item.labelKey) : moduleKey}
        subtitle={t(`modules.${moduleKey}.description`)}
        tags={<Tag color="blue">{t('nav.stage', { stage })}</Tag>}
      />

      <Card style={{ borderRadius: 14, marginBottom: 16 }}>
        <Paragraph>
          <Text strong>{t('planned.noticeTitle')}</Text>
        </Paragraph>
        <Paragraph type="secondary">
          {t('planned.notice', { stage, total: TOTAL_STAGES })}
        </Paragraph>
        <Paragraph type="secondary">{t(`modules.${moduleKey}.scope`)}</Paragraph>
        {item && !isPlanned(item) ? null : (
          <Paragraph type="secondary">{t('planned.approval')}</Paragraph>
        )}
      </Card>

      <Card style={{ borderRadius: 14 }} title={t('roadmap.title')}>
        <RoadmapCard />
      </Card>
    </>
  );
}
