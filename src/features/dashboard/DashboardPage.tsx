import { Button, Card, Empty, Typography } from 'antd';
import {
  CheckCircleFilled,
  DashboardOutlined,
  ExclamationCircleFilled,
  ExperimentOutlined,
  FileTextOutlined,
  MinusCircleFilled,
  SafetyCertificateOutlined,
  ToolOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { RoadmapCard } from '@/components/data-display/RoadmapCard';
import { StatCard } from '@/components/data-display/StatCard';
import { ORGANIZATION } from '@/core/config/organization';
import { formatDateTime } from '@/core/utils/format';
import { brand } from '@/theme/tokens';
import { useDashboardData } from './useDashboardData';
import styles from './DashboardPage.module.css';

const { Text } = Typography;

type CheckState = 'ok' | 'attention' | 'idle';

interface ReadinessCheck {
  key: string;
  label: string;
  detail: string;
  state: CheckState;
  actionLabel?: string;
  onAction?: () => void;
}

function CheckIcon({ state }: { state: CheckState }) {
  if (state === 'ok') return <CheckCircleFilled className={styles.checkIcon} data-state="ok" />;
  if (state === 'attention') {
    return <ExclamationCircleFilled className={styles.checkIcon} data-state="attention" />;
  }
  return <MinusCircleFilled className={styles.checkIcon} data-state="idle" />;
}

export function DashboardPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const data = useDashboardData();
  const loading = data === undefined;

  const openCriteria = (tab: string) => navigate(`/acceptance-criteria?tab=${tab}`);

  const checks: ReadinessCheck[] = data
    ? [
        {
          key: 'criteria',
          label: t('dashboard.readiness.criteria.label'),
          detail: t('dashboard.readiness.criteria.detail', {
            approved: data.criteria.approved,
            total: data.criteria.total,
            pending: data.criteria.pending,
          }),
          state:
            data.criteria.total > 0 && data.criteria.pending === 0
              ? 'ok'
              : data.criteria.pending > 0
                ? 'attention'
                : 'idle',
          actionLabel: t('dashboard.readiness.criteria.action'),
          onAction: () => openCriteria('criteria'),
        },
        {
          key: 'documents',
          label: t('dashboard.readiness.documents.label'),
          detail: t('dashboard.readiness.documents.detail', {
            withFile: data.documents.withFile,
            total: data.documents.total,
          }),
          state:
            data.documents.total === 0
              ? 'idle'
              : data.documents.withFile === data.documents.total
                ? 'ok'
                : 'attention',
          actionLabel: t('dashboard.readiness.documents.action'),
          onAction: () => openCriteria('documents'),
        },
        {
          key: 'methods',
          label: t('dashboard.readiness.methods.label'),
          detail: t('dashboard.readiness.methods.detail', {
            approved: data.methods.approved,
            total: data.methods.total,
          }),
          state:
            data.methods.total === 0
              ? 'idle'
              : data.methods.approved === data.methods.total
                ? 'ok'
                : 'attention',
          actionLabel: t('dashboard.readiness.methods.action'),
          onAction: () => openCriteria('methods'),
        },
        {
          key: 'compatibility',
          label: t('dashboard.readiness.compatibility.label'),
          detail:
            data.devices.total === 0
              ? t('dashboard.readiness.compatibility.none')
              : t('dashboard.readiness.compatibility.detail', {
                  verified: data.devices.verified,
                  total: data.devices.total,
                }),
          state:
            data.devices.total === 0
              ? 'idle'
              : data.devices.verified === data.devices.total
                ? 'ok'
                : 'attention',
        },
        {
          key: 'equipment',
          label: t('dashboard.readiness.equipment.label'),
          detail:
            data.equipment.total === 0
              ? t('dashboard.readiness.equipment.none')
              : t('dashboard.readiness.equipment.detail', {
                  valid: data.equipment.valid,
                  total: data.equipment.total,
                  expired: data.equipment.expired,
                }),
          state:
            data.equipment.total === 0 ? 'idle' : data.equipment.expired === 0 ? 'ok' : 'attention',
        },
      ]
    : [];

  return (
    <>
      <PageHeader
        icon={<DashboardOutlined />}
        title={t('dashboard.title')}
        subtitle={t('dashboard.subtitle', { laboratory: ORGANIZATION.letterhead.en[3] })}
      />

      <div className={styles.grid}>
        <StatCard
          label={t('dashboard.kpi.devices')}
          value={data ? `${data.devices.active} / ${data.devices.total}` : '—'}
          hint={data ? t('dashboard.kpi.devicesHint', { verified: data.devices.verified }) : ''}
          icon={<ExperimentOutlined />}
          accent={brand.tealStrong}
          loading={loading}
        />
        <StatCard
          label={t('dashboard.kpi.sessions')}
          value={data ? data.sessions.total : '—'}
          hint={
            data ? t('dashboard.kpi.sessionsHint', { pending: data.sessions.pendingApproval }) : ''
          }
          icon={<FileTextOutlined />}
          accent="#24587a"
          loading={loading}
        />
        <StatCard
          label={t('dashboard.kpi.criteria')}
          value={data ? `${data.criteria.approved} / ${data.criteria.total}` : '—'}
          hint={data ? t('dashboard.kpi.criteriaHint', { pending: data.criteria.pending }) : ''}
          icon={<SafetyCertificateOutlined />}
          accent={data && data.criteria.pending > 0 ? '#b7791f' : '#2e7d32'}
          loading={loading}
          onClick={() => openCriteria('criteria')}
        />
        <StatCard
          label={t('dashboard.kpi.equipment')}
          value={data ? `${data.equipment.valid} / ${data.equipment.total}` : '—'}
          hint={data ? t('dashboard.kpi.equipmentHint', { expired: data.equipment.expired }) : ''}
          icon={<ToolOutlined />}
          accent={data && data.equipment.expired > 0 ? '#b3261e' : brand.tealStrong}
          loading={loading}
        />
      </div>

      <div className={styles.columns}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Card
            className={styles.card}
            title={t('dashboard.readiness.title')}
            extra={<Text type="secondary">{t('dashboard.readiness.subtitle')}</Text>}
          >
            {checks.length === 0 ? (
              <Empty description={t('common.loading')} />
            ) : (
              <ul className={styles.checkList}>
                {checks.map((check) => (
                  <li className={styles.check} key={check.key}>
                    <CheckIcon state={check.state} />
                    <div className={styles.checkBody}>
                      <div className={styles.checkLabel}>{check.label}</div>
                      <div className={styles.checkDetail}>{check.detail}</div>
                    </div>
                    {check.actionLabel && check.onAction ? (
                      <Button size="small" onClick={check.onAction}>
                        {check.actionLabel}
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card
            className={styles.card}
            title={t('dashboard.activity.title')}
            extra={
              <Button size="small" onClick={() => navigate('/audit-history')}>
                {t('dashboard.activity.viewAll')}
              </Button>
            }
          >
            {data && data.recentEvents.length > 0 ? (
              <ul className={styles.events}>
                {data.recentEvents.map((event) => (
                  <li className={styles.event} key={event.id}>
                    <span className={styles.eventMain}>
                      <Text strong>{event.userName}</Text> {t(`audit.actions.${event.action}`)}{' '}
                      <Text type="secondary">
                        {t(`audit.entities.${event.entity}`)} · {event.entityId}
                      </Text>
                    </span>
                    <span className={styles.eventMeta}>{formatDateTime(event.timestamp)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty description={t('dashboard.activity.empty')} />
            )}
          </Card>
        </div>

        <Card className={styles.card} title={t('roadmap.title')}>
          <RoadmapCard />
        </Card>
      </div>
    </>
  );
}
