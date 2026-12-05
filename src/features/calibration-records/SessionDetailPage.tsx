import { useEffect, useState } from 'react';
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Descriptions,
  Empty,
  Form,
  Input,
  Modal,
  Row,
  Skeleton,
  Space,
  Steps,
  Table,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { FileTextOutlined, SendOutlined, StopOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useLocalUser } from '@/app/providers/LocalUserProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  ApprovalStatusTag,
  DecisionTag,
  OverallStatusTag,
  SessionStatusTag,
  TestStatusTag,
} from '@/components/status/DomainTags';
import { useLanguage } from '@/core/i18n/useLanguage';
import { useMediaQuery } from '@/core/hooks/useMediaQuery';
import { formatDate, formatDateTime } from '@/core/utils/format';
import { sessionsService } from '@/domain/calibration/sessionsService';
import { getTestDefinition } from '@/domain/calibration/testDefinitions';
import { ACTIVE_SESSION_STATUSES, type CalibrationTestRecord } from '@/domain/calibration/types';
import {
  CALIBRATION_WORKFLOW_STEPS,
  currentStep,
  WORKFLOW_STEP_COUNT,
} from '@/domain/calibration/workflow';
import { toErrorMessage } from '@/domain/shared/errors';
import { pickText } from '@/domain/shared/localized';
import { hasPermission } from '@/domain/shared/requirePermission';
import { ApprovalHistoryCard } from '@/features/approval/ApprovalHistoryCard';
import { ManagerApprovalPanel } from '@/features/approval/ManagerApprovalPanel';
import { TechnicalReviewPanel } from '@/features/approval/TechnicalReviewPanel';
import { useApprovalRecords } from '@/features/approval/useApprovalData';
import { CalibrationDataWorkspace } from '@/features/calibration-data/CalibrationDataWorkspace';
import {
  CertificateStepPanel,
  EnvironmentPanel,
  InstrumentVerificationPanel,
  ReferenceEquipmentSummary,
  TestSelectionPanel,
  type StepPanelProps,
} from './SessionStepPanels';
import {
  useCurrentCriteriaByTest,
  useReferenceEquipment,
  useSession,
  useSessionDevice,
  useSessionMethod,
  useSessionTests,
} from './useSessionData';
import styles from './SessionDetailPage.module.css';

const { Text } = Typography;

/**
 * Calibration session: the eleven-step workflow. Steps 1 to 3 verify the instrument,
 * the environment and the test selection; steps 4 to 8 are produced by the data-entry
 * and calculation workspace; steps 9 and 10 are the technical review and the manager
 * decision; step 11 issues the calibration certificate from the approved record.
 */
export function SessionDetailPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const { t } = useTranslation();
  const lang = useLanguage();
  const navigate = useNavigate();
  const { message } = App.useApp();
  const { actor } = useLocalUser();
  const isDesktop = useMediaQuery('(min-width: 992px)');

  const session = useSession(sessionId);
  const tests = useSessionTests(sessionId);
  const device = useSessionDevice(session?.deviceId);
  const method = useSessionMethod(session?.methodId);
  const equipment = useReferenceEquipment();
  const criteriaByTest = useCurrentCriteriaByTest();

  const [selectedStep, setSelectedStep] = useState<number | null>(null);
  const [searchParams] = useSearchParams();
  const requestedStep = Number(searchParams.get('step'));
  const records = useApprovalRecords(session?.id);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelForm] = Form.useForm<{ reason: string }>();
  const [cancelling, setCancelling] = useState(false);
  const [showTable, setShowTable] = useState(false);

  // The Approval Center opens a session at a given step, e.g. `?step=9`.
  useEffect(() => {
    if (
      Number.isInteger(requestedStep) &&
      requestedStep >= 1 &&
      requestedStep <= WORKFLOW_STEP_COUNT
    ) {
      setSelectedStep(requestedStep);
    }
  }, [requestedStep]);

  if (session === undefined) {
    return <Skeleton active paragraph={{ rows: 8 }} />;
  }
  if (session === null) {
    return (
      <Empty description={t('sessions.detail.notFound')}>
        <Button onClick={() => navigate('/calibration-records')}>{t('sessions.title')}</Button>
      </Empty>
    );
  }

  const isActive = ACTIVE_SESSION_STATUSES.includes(session.status);
  const canCancel = hasPermission(actor, 'session:create');
  const next = Math.min(currentStep(session.workflow), WORKFLOW_STEP_COUNT);
  const activeStep = selectedStep ?? next;

  const panelProps: StepPanelProps = {
    session,
    device,
    method,
    equipment: equipment ?? [],
    tests: tests ?? [],
    criteriaByTest: criteriaByTest ?? new Map(),
  };

  const testColumns: ColumnsType<CalibrationTestRecord> = [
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
      title: t('common.status'),
      key: 'status',
      render: (_, test) => <TestStatusTag status={test.status} />,
    },
    {
      title: t('decision.title'),
      key: 'decision',
      render: (_, test) => <DecisionTag decision={test.decision} />,
    },
    {
      title: t('sessions.step3.frozen'),
      key: 'frozen',
      render: (_, test) => test.criteriaIds.length,
    },
    {
      title: t('sessions.detail.executed'),
      key: 'executed',
      render: (_, test) =>
        test.executedAt ? `${formatDateTime(test.executedAt)} · ${test.executedByName ?? ''}` : '—',
    },
  ];

  const cancelSession = async () => {
    if (!actor) return;
    let values: { reason: string };
    try {
      values = await cancelForm.validateFields();
    } catch {
      return;
    }
    setCancelling(true);
    try {
      await sessionsService.cancel(session.id, values.reason, actor);
      void message.success(t('sessions.messages.cancelled'));
      setCancelOpen(false);
    } catch (cause) {
      void message.error(toErrorMessage(cause));
    } finally {
      setCancelling(false);
    }
  };

  const stepState = (step: number) =>
    session.workflow.find((state) => state.step === step)?.status ?? 'PENDING';

  // Steps 4 to 8 are produced by one calculation run and share a single workspace.
  const showWorkspace = activeStep >= 4 && activeStep <= 8;

  const workspace = showWorkspace ? (
    <CalibrationDataWorkspace
      session={session}
      tests={tests ?? []}
      onCalculated={() => setSelectedStep(4)}
    />
  ) : null;

  return (
    <>
      <PageHeader
        icon={<FileTextOutlined />}
        title={session.calibrationId}
        subtitle={`${device ? `${device.name} · ${device.manufacturer}` : '—'} · ${formatDate(
          session.calibrationDate,
        )} · ${session.operatorName}`}
        tags={
          <Space wrap>
            <SessionStatusTag status={session.status} />
            <ApprovalStatusTag status={session.approvalStatus} />
            <OverallStatusTag status={session.overallStatus} />
          </Space>
        }
        extra={
          <Space wrap>
            {session.status === 'CALCULATED' && hasPermission(actor, 'session:submit') ? (
              <Button type="primary" icon={<SendOutlined />} onClick={() => setSelectedStep(9)}>
                {t('sessions.detail.submit')}
              </Button>
            ) : null}
            {isActive ? (
              <Button
                danger
                icon={<StopOutlined />}
                disabled={!canCancel}
                onClick={() => {
                  cancelForm.resetFields();
                  setCancelOpen(true);
                }}
              >
                {t('sessions.detail.cancel')}
              </Button>
            ) : null}
          </Space>
        }
      />

      {!isActive ? (
        <Alert
          className={styles.alert}
          type="info"
          showIcon
          message={t('sessions.detail.closedNotice')}
        />
      ) : null}

      <Row gutter={[16, 16]}>
        <Col xs={24} lg={showWorkspace ? 5 : 7}>
          <Card
            className={styles.card}
            title={t('sessions.detail.steps')}
            size="small"
            styles={{ body: { paddingBlock: 12 } }}
          >
            <Steps
              size="small"
              direction="vertical"
              current={activeStep - 1}
              onChange={(index) => setSelectedStep(index + 1)}
              items={CALIBRATION_WORKFLOW_STEPS.map((definition) => {
                const complete = stepState(definition.step) === 'COMPLETE';
                return {
                  title: `${definition.step}. ${t(`workflow.steps.${definition.key}.title`)}`,
                  status: complete ? 'finish' : definition.step === activeStep ? 'process' : 'wait',
                  description: isDesktop
                    ? t(`workflow.steps.${definition.key}.description`)
                    : undefined,
                };
              })}
            />
          </Card>
        </Col>

        <Col xs={24} lg={showWorkspace ? 19 : 17}>
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            {showWorkspace ? (
              workspace
            ) : (
              <Card
                className={styles.card}
                size="small"
                title={`${activeStep}. ${t(
                  `workflow.steps.${CALIBRATION_WORKFLOW_STEPS[activeStep - 1]?.key ?? 'dataEntry'}.title`,
                )}`}
                extra={
                  stepState(activeStep) === 'COMPLETE' ? (
                    <Text type="success">{t('sessions.step.complete')}</Text>
                  ) : null
                }
              >
                {activeStep === 1 ? <InstrumentVerificationPanel {...panelProps} /> : null}
                {activeStep === 2 ? <EnvironmentPanel {...panelProps} /> : null}
                {activeStep === 3 ? <TestSelectionPanel {...panelProps} /> : null}
                {activeStep === 9 ? (
                  <TechnicalReviewPanel
                    session={session}
                    tests={tests ?? []}
                    onOpenWorkspace={() => setSelectedStep(4)}
                  />
                ) : null}
                {activeStep === 10 ? <ManagerApprovalPanel session={session} /> : null}
                {activeStep === 11 ? <CertificateStepPanel session={session} /> : null}
              </Card>
            )}

            <Card
              className={styles.card}
              size="small"
              title={t('sessions.detail.tests')}
              extra={
                showWorkspace ? (
                  <Button size="small" onClick={() => setShowTable((value) => !value)}>
                    {showTable
                      ? t('sessions.detail.hideSummary')
                      : t('sessions.detail.showSummary')}
                  </Button>
                ) : null
              }
            >
              {!showWorkspace || showTable ? (
                <Table
                  rowKey="id"
                  size="small"
                  columns={testColumns}
                  dataSource={tests ?? []}
                  loading={tests === undefined}
                  pagination={false}
                  scroll={{ x: 640 }}
                />
              ) : (
                <Text type="secondary">{t('sessions.detail.summaryHidden')}</Text>
              )}
            </Card>

            <ApprovalHistoryCard records={records} />

            <Card className={styles.card} size="small" title={t('sessions.detail.information')}>
              <Descriptions column={{ xs: 1, sm: 2 }} size="small" bordered>
                <Descriptions.Item label={t('sessions.fields.instrument')}>
                  {device ? `${device.name} · ${device.manufacturer}` : '—'}
                </Descriptions.Item>
                <Descriptions.Item label={t('sessions.fields.method')}>
                  {session.methodCode} {session.methodVersion}
                </Descriptions.Item>
                <Descriptions.Item label={t('sessions.fields.sop')}>
                  {session.sopReference || t('devices.fields.notEntered')}
                </Descriptions.Item>
                <Descriptions.Item label={t('sessions.fields.operator')}>
                  {session.operatorName}
                </Descriptions.Item>
                <Descriptions.Item label={t('sessions.detail.temperature')}>
                  {session.environmental.temperatureC ?? '—'}
                </Descriptions.Item>
                <Descriptions.Item label={t('sessions.detail.humidity')}>
                  {session.environmental.relativeHumidityPct ?? '—'}
                </Descriptions.Item>
                <Descriptions.Item label={t('sessions.detail.pressure')}>
                  {session.environmental.ambientPressureHpa ?? '—'}
                </Descriptions.Item>
                <Descriptions.Item label={t('common.createdAt')}>
                  {formatDateTime(session.createdAt)}
                </Descriptions.Item>
                <Descriptions.Item label={t('sessions.detail.referenceEquipment')}>
                  <ReferenceEquipmentSummary session={session} equipment={equipment ?? []} />
                </Descriptions.Item>
              </Descriptions>
            </Card>
          </Space>
        </Col>
      </Row>

      <Modal
        open={cancelOpen}
        onCancel={() => setCancelOpen(false)}
        onOk={() => void cancelSession()}
        confirmLoading={cancelling}
        okButtonProps={{ danger: true }}
        okText={t('sessions.detail.cancel')}
        cancelText={t('common.close')}
        destroyOnHidden
        title={t('sessions.detail.cancelTitle')}
      >
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          <Alert type="warning" showIcon message={t('sessions.detail.cancelDescription')} />
          <Form form={cancelForm} layout="vertical" requiredMark="optional">
            <Form.Item
              name="reason"
              label={t('sessions.detail.cancelReason')}
              rules={[{ required: true, min: 5, message: t('devices.archive.reasonHelp') }]}
            >
              <Input.TextArea rows={3} maxLength={500} showCount />
            </Form.Item>
          </Form>
        </Space>
      </Modal>
    </>
  );
}
