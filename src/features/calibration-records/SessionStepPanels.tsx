import { useEffect, useState } from 'react';
import {
  Alert,
  App,
  Button,
  Descriptions,
  Form,
  Input,
  InputNumber,
  Select,
  Space,
  Table,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { CheckOutlined, FilePdfOutlined, SafetyCertificateOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useLocalUser } from '@/app/providers/LocalUserProvider';
import { CompatibilityStatusTag, MethodStatusTag } from '@/components/status/DomainTags';
import { useLanguage } from '@/core/i18n/useLanguage';
import { todayIsoDate } from '@/core/services/clock';
import { formatDate, formatDateTime } from '@/core/utils/format';
import { sessionsService } from '@/domain/calibration/sessionsService';
import { getTestDefinition } from '@/domain/calibration/testDefinitions';
import {
  OPEN_SESSION_STATUSES,
  type CalibrationSession,
  type CalibrationTestRecord,
} from '@/domain/calibration/types';
import { CERTIFICATE_STEP } from '@/domain/reports/reportService';
import { canGenerateCertificate, canGenerateReport } from '@/domain/reports/types';
import type { AcceptanceCriterion } from '@/domain/criteria/types';
import type { Device } from '@/domain/devices/types';
import type { CalibrationMethod } from '@/domain/methods/types';
import { effectiveStatus, type ReferenceEquipment } from '@/domain/reference-equipment/types';
import { toErrorMessage } from '@/domain/shared/errors';
import { pickText } from '@/domain/shared/localized';
import { hasPermission } from '@/domain/shared/requirePermission';

const { Text } = Typography;

export interface StepPanelProps {
  session: CalibrationSession;
  device: Device | undefined;
  method: CalibrationMethod | undefined;
  equipment: ReferenceEquipment[];
  tests: CalibrationTestRecord[];
  criteriaByTest: Map<string, AcceptanceCriterion[]>;
}

/** Step 1 — instrument verification and reference equipment. */
export function InstrumentVerificationPanel({
  session,
  device,
  method,
  equipment,
}: StepPanelProps) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const navigate = useNavigate();
  const { actor } = useLocalUser();
  const [form] = Form.useForm<{ referenceEquipmentIds: string[]; note: string }>();
  const [submitting, setSubmitting] = useState(false);
  const canEnter = hasPermission(actor, 'session:enter-data');
  const isOpen = OPEN_SESSION_STATUSES.includes(session.status);
  const today = todayIsoDate();

  useEffect(() => {
    form.setFieldsValue({
      referenceEquipmentIds: session.referenceEquipmentIds,
      note: session.workflow.find((state) => state.step === 1)?.note ?? '',
    });
  }, [session, form]);

  const selectedIds: string[] = Form.useWatch('referenceEquipmentIds', form) ?? [];
  const hasThermometer = equipment.some(
    (item) => selectedIds.includes(item.id) && item.category === 'THERMOMETER',
  );

  const submit = async () => {
    if (!actor) return;
    const values = form.getFieldsValue();
    setSubmitting(true);
    try {
      await sessionsService.completeInstrumentVerification(
        session.id,
        { referenceEquipmentIds: values.referenceEquipmentIds ?? [], note: values.note ?? '' },
        actor,
      );
      void message.success(t('sessions.messages.stepCompleted', { step: 1 }));
    } catch (cause) {
      void message.error(toErrorMessage(cause));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      {session.sopReference.trim().length === 0 ? (
        <Alert
          type="error"
          showIcon
          message={t('sessions.step1.sopMissingTitle')}
          description={t('sessions.step1.sopMissingDescription')}
          action={
            <Button size="small" onClick={() => navigate('/lab-device')}>
              {t('sessions.step1.openInstrument')}
            </Button>
          }
        />
      ) : null}
      {device && device.compatibilityStatus !== 'VERIFIED' ? (
        <Alert type="warning" showIcon message={t('devices.compatibility.blocking')} />
      ) : null}

      <Descriptions column={{ xs: 1, sm: 2 }} size="small" bordered>
        <Descriptions.Item label={t('devices.fields.name')}>
          {device?.name ?? '—'}
        </Descriptions.Item>
        <Descriptions.Item label={t('devices.fields.manufacturer')}>
          {device?.manufacturer ?? '—'}
        </Descriptions.Item>
        <Descriptions.Item label={t('devices.fields.model')}>
          {device?.model || t('devices.fields.notEntered')}
        </Descriptions.Item>
        <Descriptions.Item label={t('devices.fields.serialNumber')}>
          {device?.serialNumber || t('devices.fields.notEntered')}
        </Descriptions.Item>
        <Descriptions.Item label={t('devices.fields.idNumber')}>
          {device?.idNumber || t('devices.fields.notEntered')}
        </Descriptions.Item>
        <Descriptions.Item label={t('sessions.fields.sop')}>
          {session.sopReference || t('devices.fields.notEntered')}
        </Descriptions.Item>
        <Descriptions.Item label={t('sessions.fields.method')}>
          {method
            ? `${method.code} ${method.version}`
            : `${session.methodCode} ${session.methodVersion}`}
        </Descriptions.Item>
        <Descriptions.Item label={t('common.status')}>
          <Space wrap>
            {method ? <MethodStatusTag status={method.status} /> : null}
            {device ? <CompatibilityStatusTag status={device.compatibilityStatus} /> : null}
          </Space>
        </Descriptions.Item>
      </Descriptions>

      <Form form={form} layout="vertical" requiredMark="optional" disabled={!isOpen}>
        <Form.Item
          name="referenceEquipmentIds"
          label={t('sessions.detail.referenceEquipment')}
          extra={t('sessions.step1.equipmentHelp')}
        >
          <Select
            mode="multiple"
            allowClear
            placeholder={t('sessions.detail.noReferenceEquipment')}
            options={equipment.map((item) => {
              const status = effectiveStatus(item, today);
              return {
                value: item.id,
                disabled: status !== 'VALID',
                label: `${item.name} · ${item.certificateNumber} · ${t(`referenceEquipment.status.${status}`)}`,
              };
            })}
          />
        </Form.Item>
        {!hasThermometer ? (
          <Alert
            style={{ marginBottom: 16 }}
            type="warning"
            showIcon
            message={t('sessions.step1.thermometerWarning')}
          />
        ) : null}
        <Form.Item name="note" label={t('common.notes')}>
          <Input.TextArea rows={2} maxLength={2000} />
        </Form.Item>
        <Button
          type="primary"
          icon={<CheckOutlined />}
          disabled={!canEnter || !isOpen}
          loading={submitting}
          onClick={() => void submit()}
        >
          {t('sessions.step1.confirm')}
        </Button>
      </Form>
    </Space>
  );
}

/** Step 2 — environmental verification. */
export function EnvironmentPanel({ session }: StepPanelProps) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const { actor } = useLocalUser();
  const [form] = Form.useForm<{
    temperatureC: number | null;
    relativeHumidityPct: number | null;
    ambientPressureHpa: number | null;
    notes: string;
  }>();
  const [submitting, setSubmitting] = useState(false);
  const canEnter = hasPermission(actor, 'session:enter-data');
  const isOpen = OPEN_SESSION_STATUSES.includes(session.status);

  useEffect(() => {
    form.setFieldsValue(session.environmental);
  }, [session, form]);

  const submit = async () => {
    if (!actor) return;
    let values;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    setSubmitting(true);
    try {
      await sessionsService.saveEnvironment(session.id, values, actor);
      void message.success(t('sessions.messages.stepCompleted', { step: 2 }));
    } catch (cause) {
      void message.error(toErrorMessage(cause));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Alert type="info" showIcon message={t('sessions.step2.rule')} />
      <Form form={form} layout="vertical" requiredMark="optional" disabled={!isOpen}>
        <Space wrap size={16} style={{ display: 'flex' }}>
          <Form.Item
            name="temperatureC"
            label={`${t('sessions.detail.temperature')} (°C)`}
            rules={[{ required: true, message: t('common.required') }]}
          >
            <InputNumber style={{ width: 160 }} min={-50} max={100} step={0.1} />
          </Form.Item>
          <Form.Item
            name="relativeHumidityPct"
            label={`${t('sessions.detail.humidity')} (%)`}
            rules={[{ required: true, message: t('common.required') }]}
          >
            <InputNumber style={{ width: 160 }} min={0} max={100} step={1} />
          </Form.Item>
          <Form.Item name="ambientPressureHpa" label={`${t('sessions.detail.pressure')} (hPa)`}>
            <InputNumber style={{ width: 160 }} min={1} max={2000} step={1} />
          </Form.Item>
        </Space>
        <Form.Item name="notes" label={t('common.notes')}>
          <Input.TextArea rows={2} maxLength={2000} />
        </Form.Item>
        <Button
          type="primary"
          icon={<CheckOutlined />}
          disabled={!canEnter || !isOpen}
          loading={submitting}
          onClick={() => void submit()}
        >
          {t('sessions.step2.confirm')}
        </Button>
      </Form>
    </Space>
  );
}

/** Step 3 — test selection with frozen acceptance criteria. */
export function TestSelectionPanel({ session, tests, criteriaByTest }: StepPanelProps) {
  const { t } = useTranslation();
  const lang = useLanguage();
  const { message } = App.useApp();
  const { actor } = useLocalUser();
  const [submitting, setSubmitting] = useState(false);
  const canEnter = hasPermission(actor, 'session:enter-data');
  const isOpen = OPEN_SESSION_STATUSES.includes(session.status);
  const step1Done = session.workflow.some((s) => s.step === 1 && s.status === 'COMPLETE');
  const step2Done = session.workflow.some((s) => s.step === 2 && s.status === 'COMPLETE');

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
      title: t('common.pages'),
      key: 'pages',
      render: (_, test) => getTestDefinition(test.testCode).sourcePages,
    },
    {
      title: t('sessions.step3.criteriaInForce'),
      key: 'criteria',
      render: (_, test) => (criteriaByTest.get(test.testCode) ?? []).length,
    },
    {
      title: t('sessions.step3.pendingApproval'),
      key: 'pending',
      render: (_, test) =>
        (criteriaByTest.get(test.testCode) ?? []).filter(
          (criterion) => criterion.approvalStatus === 'PENDING_TECHNICAL_APPROVAL',
        ).length,
    },
    {
      title: t('sessions.step3.frozen'),
      key: 'frozen',
      render: (_, test) => test.criteriaIds.length,
    },
  ];

  const confirm = async () => {
    if (!actor) return;
    setSubmitting(true);
    try {
      await sessionsService.confirmTests(session.id, actor);
      void message.success(t('sessions.messages.stepCompleted', { step: 3 }));
    } catch (cause) {
      void message.error(toErrorMessage(cause));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Alert type="info" showIcon message={t('sessions.step3.rule')} />
      {!step1Done || !step2Done ? (
        <Alert type="warning" showIcon message={t('sessions.step3.prerequisites')} />
      ) : null}
      <Table
        rowKey="id"
        size="small"
        columns={columns}
        dataSource={tests}
        pagination={false}
        scroll={{ x: 640 }}
      />
      <Button
        type="primary"
        icon={<CheckOutlined />}
        disabled={!canEnter || !isOpen || !step1Done || !step2Done}
        loading={submitting}
        onClick={() => void confirm()}
      >
        {t('sessions.step3.confirm')}
      </Button>
    </Space>
  );
}

/**
 * Step 11 — certificate generation.
 *
 * The certificate itself is produced in Calibration Reports from the approved,
 * locked record. This panel explains the rule, shows whether the step is complete
 * and opens the document.
 */
export function CertificateStepPanel({ session }: { session: CalibrationSession }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const state = session.workflow.find((item) => item.step === CERTIFICATE_STEP);
  const complete = state?.status === 'COMPLETE';
  const canCertify = canGenerateCertificate(session);
  const canReport = canGenerateReport(session);

  return (
    <Space direction="vertical" size={12} style={{ width: '100%' }}>
      <Alert type="info" showIcon message={t('sessions.step11.rule')} />
      {complete && state ? (
        <Alert
          type="success"
          showIcon
          message={t('sessions.step11.complete', {
            date: formatDateTime(state.completedAt),
            name: state.completedByName ?? '—',
          })}
          description={state.note || undefined}
        />
      ) : null}
      {!canCertify ? (
        <Alert type="warning" showIcon message={t('sessions.step11.notEligible')} />
      ) : null}
      <Space wrap>
        <Button
          type="primary"
          icon={<SafetyCertificateOutlined />}
          disabled={!canCertify}
          onClick={() => navigate(`/calibration-reports?session=${session.id}&kind=CERTIFICATE`)}
        >
          {t('sessions.step11.openCertificate')}
        </Button>
        <Button
          icon={<FilePdfOutlined />}
          disabled={!canReport}
          onClick={() => navigate(`/calibration-reports?session=${session.id}&kind=REPORT`)}
        >
          {t('sessions.step11.openReport')}
        </Button>
      </Space>
    </Space>
  );
}

/** Reference equipment recorded on the session. */
export function ReferenceEquipmentSummary({
  session,
  equipment,
}: {
  session: CalibrationSession;
  equipment: ReferenceEquipment[];
}) {
  const { t } = useTranslation();
  const today = todayIsoDate();
  const selected = equipment.filter((item) => session.referenceEquipmentIds.includes(item.id));
  if (selected.length === 0) {
    return <Text type="secondary">{t('sessions.detail.noReferenceEquipment')}</Text>;
  }
  return (
    <Space direction="vertical" size={4}>
      {selected.map((item) => (
        <Text key={item.id}>
          {item.name} · {item.certificateNumber} · {t('referenceEquipment.fields.expiryDate')}:{' '}
          {formatDate(item.expiryDate)} (
          {t(`referenceEquipment.status.${effectiveStatus(item, today)}`)})
        </Text>
      ))}
    </Space>
  );
}
