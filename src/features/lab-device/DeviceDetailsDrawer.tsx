import { Alert, Button, Descriptions, Drawer, Empty, List, Space, Tabs, Typography } from 'antd';
import {
  ExperimentOutlined,
  PlayCircleOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
  ApprovalStatusTag,
  CalibrationStatusTag,
  CompatibilityStatusTag,
  DeviceStatusTag,
  OverallStatusTag,
  SessionStatusTag,
} from '@/components/status/DomainTags';
import { formatDate, formatDateTime } from '@/core/utils/format';
import { useLanguage } from '@/core/i18n/useLanguage';
import { HPLC_TEST_DEFINITIONS } from '@/domain/calibration/testDefinitions';
import { assessCompatibility } from '@/domain/devices/compatibility';
import type { Device } from '@/domain/devices/types';
import type { CalibrationMethod } from '@/domain/methods/types';
import { pickText } from '@/domain/shared/localized';
import { useDevice, useDeviceSessions } from './useDevicesData';

const { Text } = Typography;

export interface DeviceDetailsDrawerProps {
  deviceId: string | null;
  open: boolean;
  activeTab: 'overview' | 'history';
  methods: CalibrationMethod[];
  canVerify: boolean;
  canStart: boolean;
  hasOpenSession: boolean;
  onClose: () => void;
  onEdit: (device: Device) => void;
  onArchive: (device: Device) => void;
  onReview: (device: Device) => void;
  onStart: (device: Device) => void;
}

function valueOrNotEntered(value: string, notEntered: string): string {
  return value.trim().length > 0 ? value : notEntered;
}

/** Instrument details: identity, calibration state, compatibility and history. */
export function DeviceDetailsDrawer({
  deviceId,
  open,
  activeTab,
  methods,
  canVerify,
  canStart,
  hasOpenSession,
  onClose,
  onEdit,
  onArchive,
  onReview,
  onStart,
}: DeviceDetailsDrawerProps) {
  const { t } = useTranslation();
  const lang = useLanguage();
  const navigate = useNavigate();
  const device = useDevice(deviceId);
  const sessions = useDeviceSessions(deviceId);
  const notEntered = t('devices.fields.notEntered');

  const method = methods.find((entry) => entry.id === device?.methodId) ?? null;
  const assessment = device ? assessCompatibility(device, method) : null;

  return (
    <Drawer
      open={open}
      onClose={onClose}
      width={760}
      destroyOnHidden
      title={t('devices.details.title')}
      extra={
        device ? (
          <Space>
            <Button onClick={() => onEdit(device)}>{t('devices.actions.edit')}</Button>
            {device.status === 'ACTIVE' ? (
              <Button danger onClick={() => onArchive(device)}>
                {t('devices.actions.archive')}
              </Button>
            ) : null}
          </Space>
        ) : null
      }
    >
      {!device ? (
        <Empty description={t('devices.details.notFound')} />
      ) : (
        <Tabs
          defaultActiveKey={activeTab}
          items={[
            {
              key: 'overview',
              label: t('devices.details.overview'),
              children: (
                <Space direction="vertical" size={16} style={{ width: '100%' }}>
                  <Descriptions
                    title={t('devices.details.identity')}
                    column={{ xs: 1, sm: 2 }}
                    size="small"
                    bordered
                  >
                    <Descriptions.Item label={t('devices.fields.name')}>
                      {device.name}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('devices.fields.instrumentType')}>
                      {device.instrumentType}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('devices.fields.manufacturer')}>
                      {device.manufacturer}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('devices.fields.model')}>
                      {valueOrNotEntered(device.model, notEntered)}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('devices.fields.serialNumber')}>
                      {valueOrNotEntered(device.serialNumber, notEntered)}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('devices.fields.idNumber')}>
                      {valueOrNotEntered(device.idNumber, notEntered)}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('devices.fields.sopNumber')}>
                      {valueOrNotEntered(device.sopNumber, notEntered)}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('common.status')}>
                      <DeviceStatusTag status={device.status} />
                    </Descriptions.Item>
                  </Descriptions>

                  <Descriptions
                    title={t('devices.details.calibration')}
                    column={{ xs: 1, sm: 2 }}
                    size="small"
                    bordered
                  >
                    <Descriptions.Item label={t('devices.details.calibrationStatus')}>
                      <CalibrationStatusTag status={device.calibrationStatus} />
                    </Descriptions.Item>
                    <Descriptions.Item label={t('devices.details.lastCalibration')}>
                      {formatDate(device.lastCalibrationDate)}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('devices.details.nextDue')}>
                      {device.nextCalibrationDueDate
                        ? formatDate(device.nextCalibrationDueDate)
                        : t('devices.details.dueNotConfigured')}
                    </Descriptions.Item>
                  </Descriptions>

                  <Descriptions
                    title={t('devices.compatibility.title')}
                    column={{ xs: 1, sm: 2 }}
                    size="small"
                    bordered
                  >
                    <Descriptions.Item label={t('common.status')}>
                      <CompatibilityStatusTag status={device.compatibilityStatus} />
                    </Descriptions.Item>
                    <Descriptions.Item label={t('devices.compatibility.method')}>
                      {method ? `${method.code} ${method.version}` : t('common.none')}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('devices.compatibility.reviewedBy')}>
                      {device.compatibilityVerifiedByName ?? t('devices.compatibility.noReview')}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('devices.compatibility.reviewedAt')}>
                      {formatDateTime(device.compatibilityVerifiedAt)}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('devices.compatibility.note')}>
                      {device.compatibilityNote || '—'}
                    </Descriptions.Item>
                  </Descriptions>

                  {assessment && assessment.issues.length > 0 ? (
                    <Alert
                      type="warning"
                      showIcon
                      message={t('devices.compatibility.assessmentTitle')}
                      description={
                        <ul style={{ margin: 0, paddingInlineStart: 18 }}>
                          {assessment.issues.map((issue) => (
                            <li key={issue}>{t(`devices.compatibility.issues.${issue}`)}</li>
                          ))}
                        </ul>
                      }
                    />
                  ) : null}

                  {device.compatibilityStatus !== 'VERIFIED' ? (
                    <Alert type="error" showIcon message={t('devices.compatibility.blocking')} />
                  ) : null}

                  <Space wrap>
                    <Button
                      icon={<SafetyCertificateOutlined />}
                      disabled={!canVerify || device.status !== 'ACTIVE'}
                      onClick={() => onReview(device)}
                    >
                      {t('devices.actions.verify')}
                    </Button>
                    <Button
                      type="primary"
                      icon={<PlayCircleOutlined />}
                      disabled={!canStart || device.status !== 'ACTIVE' || hasOpenSession}
                      onClick={() => onStart(device)}
                    >
                      {t('devices.actions.start')}
                    </Button>
                  </Space>
                  {hasOpenSession ? (
                    <Text type="secondary">{t('devices.startBlocked.openSession')}</Text>
                  ) : null}
                </Space>
              ),
            },
            {
              key: 'history',
              label: t('devices.details.sessions'),
              children:
                !sessions || sessions.length === 0 ? (
                  <Empty description={t('devices.details.noSessions')} />
                ) : (
                  <List
                    dataSource={sessions}
                    renderItem={(session) => (
                      <List.Item
                        actions={[
                          <Button
                            key="open"
                            type="link"
                            onClick={() => {
                              onClose();
                              navigate(`/calibration-records/${session.id}`);
                            }}
                          >
                            {t('sessions.detail.open')}
                          </Button>,
                        ]}
                      >
                        <List.Item.Meta
                          title={session.calibrationId}
                          description={`${formatDate(session.calibrationDate)} · ${session.operatorName}`}
                        />
                        <Space wrap>
                          <SessionStatusTag status={session.status} />
                          <ApprovalStatusTag status={session.approvalStatus} />
                          <OverallStatusTag status={session.overallStatus} />
                        </Space>
                      </List.Item>
                    )}
                  />
                ),
            },
            {
              key: 'tests',
              label: t('devices.details.tests'),
              children: (
                <List
                  dataSource={[...HPLC_TEST_DEFINITIONS]}
                  renderItem={(definition) => (
                    <List.Item>
                      <List.Item.Meta
                        avatar={<ExperimentOutlined />}
                        title={`${definition.code} — ${pickText(definition.name, lang)}`}
                        description={pickText(definition.structure, lang)}
                      />
                      <Text type="secondary">
                        {t('criteria.pagesValue', { pages: definition.sourcePages })}
                      </Text>
                    </List.Item>
                  )}
                />
              ),
            },
          ]}
        />
      )}
    </Drawer>
  );
}
