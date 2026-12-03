import { useState } from 'react';
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Descriptions,
  Empty,
  Row,
  Space,
  Tooltip,
  Typography,
} from 'antd';
import {
  EditOutlined,
  ExperimentOutlined,
  HistoryOutlined,
  InboxOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useLocalUser } from '@/app/providers/LocalUserProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatCard } from '@/components/data-display/StatCard';
import {
  CalibrationStatusTag,
  CompatibilityStatusTag,
  DeviceStatusTag,
} from '@/components/status/DomainTags';
import { sessionsService } from '@/domain/calibration/sessionsService';
import type { Device } from '@/domain/devices/types';
import { toErrorMessage } from '@/domain/shared/errors';
import { hasPermission } from '@/domain/shared/requirePermission';
import { ArchiveDeviceModal } from './ArchiveDeviceModal';
import { CompatibilityReviewModal } from './CompatibilityReviewModal';
import { DeviceDetailsDrawer } from './DeviceDetailsDrawer';
import { DeviceFormModal } from './DeviceFormModal';
import { useCalibrationMethods, useDevices, useOpenSessionsByDevice } from './useDevicesData';
import styles from './LabDevicePage.module.css';

const { Text } = Typography;

/**
 * LAB DEVICE — instrument registry.
 *
 * The initial configuration is HPLC / PerkinElmer; the model, serial number,
 * instrument ID and SOP number stay empty until entered. Instruments are archived,
 * never deleted.
 */
export function LabDevicePage() {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const navigate = useNavigate();
  const { actor } = useLocalUser();
  const devices = useDevices();
  const methods = useCalibrationMethods();
  const openSessions = useOpenSessionsByDevice();

  const canCreate = hasPermission(actor, 'device:create');
  const canEdit = hasPermission(actor, 'device:edit');
  const canArchive = hasPermission(actor, 'device:archive');
  const canVerify = hasPermission(actor, 'device:verify-compatibility');
  const canStart = hasPermission(actor, 'session:create');

  const [formState, setFormState] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    device: Device | null;
  }>({ open: false, mode: 'create', device: null });
  const [archiveDevice, setArchiveDevice] = useState<Device | null>(null);
  const [reviewDevice, setReviewDevice] = useState<Device | null>(null);
  const [details, setDetails] = useState<{
    deviceId: string | null;
    tab: 'overview' | 'history';
  }>({ deviceId: null, tab: 'overview' });
  const [startingId, setStartingId] = useState<string | null>(null);

  const list = devices ?? [];
  const counts = {
    total: list.length,
    active: list.filter((device) => device.status === 'ACTIVE').length,
    reviewRequired: list.filter(
      (device) => device.status === 'ACTIVE' && device.compatibilityStatus !== 'VERIFIED',
    ).length,
    inProgress: list.filter((device) => device.calibrationStatus === 'IN_PROGRESS').length,
  };

  const startCalibration = async (device: Device) => {
    if (!actor) return;
    setStartingId(device.id);
    try {
      const session = await sessionsService.create(device.id, actor);
      void message.success(t('devices.messages.sessionCreated', { id: session.calibrationId }));
      setDetails({ deviceId: null, tab: 'overview' });
      navigate(`/calibration-records/${session.id}`);
    } catch (cause) {
      void message.error(toErrorMessage(cause));
    } finally {
      setStartingId(null);
    }
  };

  return (
    <>
      <PageHeader
        icon={<ExperimentOutlined />}
        title={t('devices.title')}
        subtitle={t('devices.subtitle')}
        extra={
          <Tooltip title={canCreate ? undefined : t('devices.permission.create')}>
            <span>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                disabled={!canCreate}
                onClick={() => setFormState({ open: true, mode: 'create', device: null })}
              >
                {t('devices.actions.add')}
              </Button>
            </span>
          </Tooltip>
        }
      />

      {counts.reviewRequired > 0 ? (
        <Alert
          className={styles.alert}
          type="warning"
          showIcon
          message={t('devices.compatibility.warning')}
        />
      ) : null}

      {list.length > 0 ? (
        <div className={styles.kpis}>
          <StatCard label={t('devices.kpi.total')} value={counts.total} accent="#2f6f6b" />
          <StatCard label={t('devices.kpi.active')} value={counts.active} accent="#2e7d32" />
          <StatCard
            label={t('devices.kpi.reviewRequired')}
            value={counts.reviewRequired}
            accent="#b7791f"
          />
          <StatCard
            label={t('devices.kpi.inProgress')}
            value={counts.inProgress}
            accent="#24587a"
          />
        </div>
      ) : null}

      {devices === undefined ? null : list.length === 0 ? (
        <Card className={styles.emptyCard}>
          <Empty
            image={<InboxOutlined className={styles.emptyIcon} />}
            description={
              <Space direction="vertical" size={4}>
                <Text strong>{t('devices.empty.title')}</Text>
                <Text type="secondary">{t('devices.empty.description')}</Text>
              </Space>
            }
          >
            <Button
              type="primary"
              icon={<PlusOutlined />}
              disabled={!canCreate}
              onClick={() => setFormState({ open: true, mode: 'create', device: null })}
            >
              {t('devices.actions.add')}
            </Button>
          </Empty>
        </Card>
      ) : (
        <Row gutter={[16, 16]}>
          {list.map((device) => {
            const hasOpenSession = openSessions?.has(device.id) ?? false;
            const startDisabled =
              !canStart || device.status !== 'ACTIVE' || hasOpenSession || startingId === device.id;
            return (
              <Col xs={24} lg={12} xxl={8} key={device.id}>
                <Card className={styles.deviceCard}>
                  <div className={styles.cardHeader}>
                    <div className={styles.icon}>
                      <ExperimentOutlined />
                    </div>
                    <div className={styles.identity}>
                      <Typography.Title level={5} style={{ margin: 0 }}>
                        {device.name}
                      </Typography.Title>
                      <Text type="secondary">
                        {device.manufacturer}
                        {device.model ? ` · ${device.model}` : ''}
                      </Text>
                    </div>
                  </div>

                  <Descriptions column={1} size="small" colon={false}>
                    <Descriptions.Item label={t('devices.fields.serialNumber')}>
                      {device.serialNumber || t('devices.fields.notEntered')}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('devices.fields.idNumber')}>
                      {device.idNumber || t('devices.fields.notEntered')}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('devices.fields.sopNumber')}>
                      {device.sopNumber || t('devices.fields.notEntered')}
                    </Descriptions.Item>
                  </Descriptions>

                  <Space wrap className={styles.tags}>
                    <DeviceStatusTag status={device.status} />
                    <CalibrationStatusTag status={device.calibrationStatus} />
                    <CompatibilityStatusTag status={device.compatibilityStatus} />
                  </Space>

                  <div className={styles.actions}>
                    <Button
                      icon={<SafetyCertificateOutlined />}
                      onClick={() => setDetails({ deviceId: device.id, tab: 'overview' })}
                    >
                      {t('devices.actions.view')}
                    </Button>
                    <Button
                      icon={<EditOutlined />}
                      disabled={!canEdit || device.status !== 'ACTIVE'}
                      onClick={() => setFormState({ open: true, mode: 'edit', device })}
                    >
                      {t('devices.actions.edit')}
                    </Button>
                    <Button
                      icon={<HistoryOutlined />}
                      onClick={() => setDetails({ deviceId: device.id, tab: 'history' })}
                    >
                      {t('devices.actions.history')}
                    </Button>
                    <Tooltip
                      title={
                        hasOpenSession
                          ? t('devices.startBlocked.openSession')
                          : !canStart
                            ? t('devices.permission.start')
                            : undefined
                      }
                    >
                      <span>
                        <Button
                          type="primary"
                          icon={<PlayCircleOutlined />}
                          disabled={startDisabled}
                          loading={startingId === device.id}
                          onClick={() => void startCalibration(device)}
                        >
                          {t('devices.actions.start')}
                        </Button>
                      </span>
                    </Tooltip>
                    <Button
                      danger
                      disabled={!canArchive || device.status !== 'ACTIVE'}
                      onClick={() => setArchiveDevice(device)}
                    >
                      {t('devices.actions.archive')}
                    </Button>
                  </div>
                </Card>
              </Col>
            );
          })}
        </Row>
      )}

      <DeviceFormModal
        open={formState.open}
        mode={formState.mode}
        device={formState.device}
        onClose={() => setFormState({ open: false, mode: 'create', device: null })}
      />
      <ArchiveDeviceModal
        open={archiveDevice !== null}
        device={archiveDevice}
        onClose={() => setArchiveDevice(null)}
      />
      <CompatibilityReviewModal
        open={reviewDevice !== null}
        device={reviewDevice}
        methods={methods ?? []}
        onClose={() => setReviewDevice(null)}
      />
      <DeviceDetailsDrawer
        deviceId={details.deviceId}
        open={details.deviceId !== null}
        activeTab={details.tab}
        methods={methods ?? []}
        canVerify={canVerify}
        canStart={canStart}
        hasOpenSession={details.deviceId ? (openSessions?.has(details.deviceId) ?? false) : false}
        onClose={() => setDetails({ deviceId: null, tab: 'overview' })}
        onEdit={(device) => {
          setDetails({ deviceId: null, tab: 'overview' });
          setFormState({ open: true, mode: 'edit', device });
        }}
        onArchive={(device) => {
          setDetails({ deviceId: null, tab: 'overview' });
          setArchiveDevice(device);
        }}
        onReview={(device) => setReviewDevice(device)}
        onStart={(device) => void startCalibration(device)}
      />
    </>
  );
}
