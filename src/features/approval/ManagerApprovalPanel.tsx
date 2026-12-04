import { useState } from 'react';
import {
  Alert,
  App,
  Button,
  Card,
  Checkbox,
  Descriptions,
  Form,
  Input,
  Modal,
  Space,
  Typography,
} from 'antd';
import { CheckCircleOutlined, CloseCircleOutlined, RollbackOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useLocalUser } from '@/app/providers/LocalUserProvider';
import { OverallStatusTag } from '@/components/status/DomainTags';
import { StatusTag } from '@/components/status/StatusTag';
import { useLanguage } from '@/core/i18n/useLanguage';
import { formatDateTime } from '@/core/utils/format';
import { approvalService } from '@/domain/calibration/approvalService';
import type { ApprovalRecord, CalibrationSession } from '@/domain/calibration/types';
import { toErrorMessage } from '@/domain/shared/errors';
import { pickText } from '@/domain/shared/localized';
import { hasPermission } from '@/domain/shared/requirePermission';
import { officialDecisionTone } from './approvalFormat';
import { useApprovalRecords } from './useApprovalData';

const { Text } = Typography;

export interface ManagerApprovalPanelProps {
  session: CalibrationSession;
}

type DecisionAction = 'APPROVE' | 'REJECT' | 'REQUEST_CORRECTION';

interface DecisionFormValues {
  reason: string;
  confirmed: boolean;
}

function latest(records: readonly ApprovalRecord[], action: ApprovalRecord['action']) {
  return records.filter((record) => record.action === action).pop() ?? null;
}

/**
 * Step 10 — manager approval.
 *
 * The manager approves, rejects or requests a correction. An approval is only
 * possible after a completed technical review and only when the calculation produced
 * an overall PASS or FAIL; a pending result can never become an official PASS.
 */
export function ManagerApprovalPanel({ session }: ManagerApprovalPanelProps) {
  const { t } = useTranslation();
  const lang = useLanguage();
  const { message } = App.useApp();
  const { actor } = useLocalUser();
  const records = useApprovalRecords(session.id);

  const [pending, setPending] = useState<DecisionAction | null>(null);
  const [deciding, setDeciding] = useState(false);
  const [form] = Form.useForm<DecisionFormValues>();

  const canApprove = hasPermission(actor, 'session:approve');
  const canReject = hasPermission(actor, 'session:reject');
  const canRequestCorrection = hasPermission(actor, 'session:request-correction');
  const mayDecide = canApprove || canReject || canRequestCorrection;

  const reviewable = session.status === 'SUBMITTED' || session.status === 'UNDER_REVIEW';
  const reviewed = session.status === 'UNDER_REVIEW';
  const decidable = session.overallStatus === 'PASS' || session.overallStatus === 'FAIL';

  const open = (action: DecisionAction) => {
    form.resetFields();
    setPending(action);
  };

  const decide = async () => {
    if (!actor || !pending) return;
    let values: DecisionFormValues;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    setDeciding(true);
    try {
      if (pending === 'APPROVE') {
        await approvalService.approve(session.id, values, actor);
      } else if (pending === 'REJECT') {
        await approvalService.reject(session.id, values.reason, actor);
      } else {
        await approvalService.requestCorrection(session.id, values.reason, actor);
      }
      void message.success(t(`approval.decision.success.${pending}`));
      setPending(null);
    } catch (cause) {
      void message.error(toErrorMessage(cause));
    } finally {
      setDeciding(false);
    }
  };

  const rejection = records ? latest(records, 'REJECT') : null;

  const decisionCard = (
    <Card size="small" title={t('approval.decision.title')}>
      <Space direction="vertical" size={12} style={{ width: '100%' }}>
        {!reviewed ? (
          <Alert type="info" showIcon message={t('approval.decision.reviewRequired')} />
        ) : null}
        <Space wrap>
          <Text>{t('approval.decision.result')}:</Text>
          <OverallStatusTag status={session.overallStatus} />
        </Space>
        {decidable ? (
          <Alert
            type={session.overallStatus === 'PASS' ? 'success' : 'error'}
            showIcon
            message={t('approval.decision.willBecome', {
              decision: t(
                `approval.officialDecision.${
                  session.overallStatus === 'PASS' ? 'OFFICIAL_PASS' : 'OFFICIAL_FAIL'
                }`,
              ),
            })}
          />
        ) : (
          <Alert
            type="warning"
            showIcon
            message={t('approval.decision.pendingBlocked')}
            description={
              session.overallReasons.length > 0 ? (
                <ul style={{ margin: 0, paddingInlineStart: 20 }}>
                  {session.overallReasons.map((reason, index) => (
                    <li key={index}>{pickText(reason, lang)}</li>
                  ))}
                </ul>
              ) : undefined
            }
          />
        )}
        <Space wrap>
          <Button
            type="primary"
            icon={<CheckCircleOutlined />}
            disabled={!canApprove || !reviewed || !decidable}
            onClick={() => open('APPROVE')}
          >
            {t('approval.decision.approve')}
          </Button>
          <Button
            danger
            icon={<CloseCircleOutlined />}
            disabled={!canReject}
            onClick={() => open('REJECT')}
          >
            {t('approval.decision.reject')}
          </Button>
          <Button
            icon={<RollbackOutlined />}
            disabled={!canRequestCorrection}
            onClick={() => open('REQUEST_CORRECTION')}
          >
            {t('approval.decision.requestCorrection')}
          </Button>
        </Space>
      </Space>
    </Card>
  );

  const approvedCard = (
    <Card size="small" title={t('approval.decision.approvedTitle')}>
      <Space direction="vertical" size={12} style={{ width: '100%' }}>
        <Descriptions column={{ xs: 1, sm: 2 }} size="small" bordered>
          <Descriptions.Item label={t('approval.officialDecision.label')}>
            <StatusTag
              tone={officialDecisionTone(session.officialDecision)}
              label={t(`approval.officialDecision.${session.officialDecision}`)}
            />
          </Descriptions.Item>
          <Descriptions.Item label={t('results.overall')}>
            <OverallStatusTag status={session.overallStatus} />
          </Descriptions.Item>
          <Descriptions.Item label={t('approval.decision.approvedBy')}>
            {session.approvedByName ?? '—'}
          </Descriptions.Item>
          <Descriptions.Item label={t('approval.decision.approvedAt')}>
            {formatDateTime(session.approvedAt)}
          </Descriptions.Item>
        </Descriptions>
        <Alert type="info" showIcon message={t('approval.decision.lockedNotice')} />
        <Text type="secondary">{t('approval.decision.signatureNotice')}</Text>
      </Space>
    </Card>
  );

  const rejectedCard = (
    <Card size="small" title={t('approval.decision.rejectedTitle')}>
      <Descriptions column={{ xs: 1, sm: 2 }} size="small" bordered>
        <Descriptions.Item label={t('approval.decision.rejectedBy')}>
          {rejection?.actorName ?? '—'}
        </Descriptions.Item>
        <Descriptions.Item label={t('approval.decision.rejectedAt')}>
          {formatDateTime(rejection?.timestamp)}
        </Descriptions.Item>
        <Descriptions.Item label={t('approval.decision.reason')} span={2}>
          {rejection?.reason ?? '—'}
        </Descriptions.Item>
      </Descriptions>
    </Card>
  );

  const reasonRequired = pending !== null && pending !== 'APPROVE';

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      {reviewable ? (
        mayDecide ? (
          decisionCard
        ) : (
          <Alert type="info" showIcon message={t('approval.decision.noPermission')} />
        )
      ) : null}
      {session.status === 'APPROVED' ? approvedCard : null}
      {session.status === 'REJECTED' ? rejectedCard : null}
      {session.status === 'CORRECTION_REQUESTED' ? (
        <Alert type="warning" showIcon message={t('approval.decision.correctionPending')} />
      ) : null}
      {!reviewable &&
      session.status !== 'APPROVED' &&
      session.status !== 'REJECTED' &&
      session.status !== 'CORRECTION_REQUESTED' ? (
        <Alert type="info" showIcon message={t('approval.decision.none')} />
      ) : null}

      <Modal
        open={pending !== null}
        onCancel={() => setPending(null)}
        onOk={() => void decide()}
        confirmLoading={deciding}
        destroyOnHidden
        okButtonProps={{ danger: pending === 'REJECT' }}
        okText={pending ? t(`approval.decision.${actionKey(pending)}`) : t('common.confirm')}
        cancelText={t('common.cancel')}
        title={
          pending === 'APPROVE'
            ? t('approval.decision.approveTitle')
            : pending === 'REJECT'
              ? t('approval.decision.rejectTitle')
              : t('approval.decision.correctionTitle')
        }
      >
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          <Alert
            type="warning"
            showIcon
            message={
              pending === 'APPROVE'
                ? t('approval.decision.approveDescription')
                : pending === 'REJECT'
                  ? t('approval.decision.rejectDescription')
                  : t('approval.decision.correctionDescription')
            }
          />
          <Form form={form} layout="vertical" requiredMark="optional" disabled={deciding}>
            <Form.Item
              name="reason"
              label={
                pending === 'APPROVE'
                  ? t('approval.decision.approveNote')
                  : t('approval.decision.reason')
              }
              extra={reasonRequired ? t('approval.decision.reasonHelp') : undefined}
              rules={
                reasonRequired
                  ? [{ required: true, min: 5, message: t('approval.decision.reasonHelp') }]
                  : []
              }
            >
              <Input.TextArea rows={3} maxLength={2000} showCount />
            </Form.Item>
            {pending === 'APPROVE' ? (
              <>
                <Alert type="info" showIcon message={t('approval.decision.signatureNotice')} />
                <Form.Item
                  name="confirmed"
                  valuePropName="checked"
                  rules={[{ required: true, message: t('common.required') }]}
                >
                  <Checkbox>{t('approval.decision.approveConfirm')}</Checkbox>
                </Form.Item>
              </>
            ) : null}
          </Form>
        </Space>
      </Modal>
    </Space>
  );
}

/** Translation key of the button of a decision. */
function actionKey(action: DecisionAction): string {
  switch (action) {
    case 'APPROVE':
      return 'approve';
    case 'REJECT':
      return 'reject';
    case 'REQUEST_CORRECTION':
      return 'requestCorrection';
  }
}
