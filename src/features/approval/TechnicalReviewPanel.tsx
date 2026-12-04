import { useEffect, useState } from 'react';
import { Alert, App, Button, Card, Checkbox, Form, Input, Space, Table, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { CheckOutlined, SendOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useLocalUser } from '@/app/providers/LocalUserProvider';
import { DecisionTag } from '@/components/status/DomainTags';
import { useLanguage } from '@/core/i18n/useLanguage';
import { approvalService } from '@/domain/calibration/approvalService';
import { getTestDefinition } from '@/domain/calibration/testDefinitions';
import {
  REVIEW_CHECKLIST_ITEMS,
  type ApprovalRecord,
  type CalibrationSession,
  type CalibrationTestRecord,
  type ReviewChecklistItem,
} from '@/domain/calibration/types';
import { toErrorMessage } from '@/domain/shared/errors';
import { pickText } from '@/domain/shared/localized';
import { hasPermission } from '@/domain/shared/requirePermission';
import { ReviewSummary } from './ReviewSummary';
import { SessionDashboard } from './SessionDashboard';
import { useApprovalRecords } from './useApprovalData';

const { Text } = Typography;

export interface TechnicalReviewPanelProps {
  session: CalibrationSession;
  tests: CalibrationTestRecord[];
  /** Opens the data-entry and calculation workspace (steps 4 to 8). */
  onOpenWorkspace?: () => void;
}

interface SubmitFormValues {
  technicalRemarks: string;
  deviations: string;
  rawDataArchiveLocation: string;
  attachmentReferences: string;
  confirmedReview: boolean;
}

interface ReviewFormValues {
  checklist: Record<ReviewChecklistItem, boolean>;
  overallAssessment: string;
  openDeviations: string;
  testNotes: Record<string, string>;
}

function latest(records: readonly ApprovalRecord[], action: ApprovalRecord['action']) {
  return records.filter((record) => record.action === action).pop() ?? null;
}

/**
 * Step 9 — technical review.
 *
 * Shows the results dashboard of the session and, depending on its state, the
 * submission form of the engineer, the review form of the department manager or the
 * record of a completed review. The panel never calculates and never decides.
 */
export function TechnicalReviewPanel({
  session,
  tests,
  onOpenWorkspace,
}: TechnicalReviewPanelProps) {
  const { t } = useTranslation();
  const lang = useLanguage();
  const { message } = App.useApp();
  const { actor } = useLocalUser();
  const records = useApprovalRecords(session.id);

  const [submitForm] = Form.useForm<SubmitFormValues>();
  const [reviewForm] = Form.useForm<ReviewFormValues>();
  const [submitting, setSubmitting] = useState(false);
  const [reviewing, setReviewing] = useState(false);

  const canSubmit = hasPermission(actor, 'session:submit');
  const canReview = hasPermission(actor, 'session:review');
  const resubmission = session.approvalStatus === 'CORRECTION_REQUESTED';

  useEffect(() => {
    submitForm.setFieldsValue({
      technicalRemarks: session.technicalRemarks,
      deviations: session.deviations,
      rawDataArchiveLocation: session.rawDataArchiveLocation,
      attachmentReferences: session.attachmentReferences,
      confirmedReview: false,
    });
  }, [session, submitForm]);

  const submit = async () => {
    if (!actor) return;
    let values: SubmitFormValues;
    try {
      values = await submitForm.validateFields();
    } catch {
      return;
    }
    setSubmitting(true);
    try {
      if (resubmission) {
        await approvalService.resubmit(session.id, values, actor);
        void message.success(t('approval.submit.resubmitSuccess'));
      } else {
        await approvalService.submit(session.id, values, actor);
        void message.success(t('approval.submit.success'));
      }
    } catch (cause) {
      void message.error(toErrorMessage(cause));
    } finally {
      setSubmitting(false);
    }
  };

  const completeReview = async () => {
    if (!actor) return;
    let values: ReviewFormValues;
    try {
      values = await reviewForm.validateFields();
    } catch {
      return;
    }
    setReviewing(true);
    try {
      await approvalService.review(session.id, values, actor);
      void message.success(t('approval.review.success'));
    } catch (cause) {
      void message.error(toErrorMessage(cause));
    } finally {
      setReviewing(false);
    }
  };

  const correction = records ? latest(records, 'REQUEST_CORRECTION') : null;
  const reviewRecord = records ? latest(records, 'REVIEW') : null;

  const reviewColumns: ColumnsType<CalibrationTestRecord> = [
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
      title: t('decision.title'),
      key: 'decision',
      width: 170,
      render: (_, test) => <DecisionTag decision={test.decision} />,
    },
    {
      title: t('approval.review.testNotes'),
      key: 'note',
      render: (_, test) => (
        <Form.Item name={['testNotes', test.testCode]} style={{ marginBottom: 0 }}>
          <Input.TextArea
            rows={1}
            maxLength={1000}
            placeholder={t('approval.review.testNotesPlaceholder')}
          />
        </Form.Item>
      ),
    },
  ];

  const submitCard = (
    <Card
      size="small"
      title={resubmission ? t('approval.submit.resubmitTitle') : t('approval.submit.title')}
    >
      <Space direction="vertical" size={12} style={{ width: '100%' }}>
        <Text type="secondary">
          {resubmission
            ? t('approval.submit.resubmitDescription', { revision: session.revision + 1 })
            : t('approval.submit.description')}
        </Text>
        <Form form={submitForm} layout="vertical" requiredMark="optional" disabled={submitting}>
          <Form.Item name="technicalRemarks" label={t('approval.submit.technicalRemarks')}>
            <Input.TextArea rows={2} maxLength={4000} />
          </Form.Item>
          <Form.Item name="deviations" label={t('approval.submit.deviations')}>
            <Input.TextArea rows={2} maxLength={4000} />
          </Form.Item>
          <Form.Item
            name="rawDataArchiveLocation"
            label={t('approval.submit.rawDataArchiveLocation')}
          >
            <Input maxLength={1000} />
          </Form.Item>
          <Form.Item name="attachmentReferences" label={t('approval.submit.attachmentReferences')}>
            <Input.TextArea rows={2} maxLength={2000} />
          </Form.Item>
          <Form.Item
            name="confirmedReview"
            valuePropName="checked"
            rules={[{ required: true, message: t('common.required') }]}
          >
            <Checkbox>{t('approval.submit.confirmation')}</Checkbox>
          </Form.Item>
          <Button
            type="primary"
            icon={<SendOutlined />}
            loading={submitting}
            onClick={() => void submit()}
          >
            {resubmission ? t('approval.submit.resubmit') : t('approval.submit.submit')}
          </Button>
        </Form>
      </Space>
    </Card>
  );

  const reviewCard = (
    <Card size="small" title={t('approval.review.title')}>
      <Space direction="vertical" size={12} style={{ width: '100%' }}>
        <Alert type="info" showIcon message={t('approval.review.rule')} />
        <Alert type="warning" showIcon message={t('approval.review.sourceRule')} />
        <Form form={reviewForm} layout="vertical" requiredMark="optional" disabled={reviewing}>
          <Text strong>{t('approval.review.checklist.title')}</Text>
          <div>
            <Space wrap>
              {REVIEW_CHECKLIST_ITEMS.map((item) => (
                <Form.Item
                  key={item}
                  name={['checklist', item]}
                  valuePropName="checked"
                  rules={[{ required: true, message: t('common.required') }]}
                  style={{ marginBottom: 8 }}
                >
                  <Checkbox>{t(`approval.review.checklist.${item}`)}</Checkbox>
                </Form.Item>
              ))}
            </Space>
          </div>
          <Table
            rowKey="id"
            size="small"
            columns={reviewColumns}
            dataSource={tests}
            pagination={false}
            scroll={{ x: 640 }}
          />
          <Form.Item
            name="overallAssessment"
            label={t('approval.review.overallAssessment')}
            rules={[{ required: true, min: 5, message: t('approval.review.assessmentHelp') }]}
            style={{ marginTop: 16 }}
          >
            <Input.TextArea rows={3} maxLength={4000} showCount />
          </Form.Item>
          <Form.Item name="openDeviations" label={t('approval.review.openDeviations')}>
            <Input.TextArea rows={2} maxLength={4000} />
          </Form.Item>
          <Button
            type="primary"
            icon={<CheckOutlined />}
            loading={reviewing}
            onClick={() => void completeReview()}
          >
            {t('approval.review.complete')}
          </Button>
        </Form>
      </Space>
    </Card>
  );

  let stateBlock: React.ReactNode = null;
  if (session.status === 'DRAFT' || session.status === 'IN_PROGRESS') {
    stateBlock = <Alert type="info" showIcon message={t('approval.submit.notCalculated')} />;
  } else if (session.status === 'CALCULATED') {
    stateBlock = canSubmit ? (
      submitCard
    ) : (
      <Alert type="info" showIcon message={t('approval.submit.waiting')} />
    );
  } else if (session.status === 'SUBMITTED') {
    stateBlock = canReview ? (
      reviewCard
    ) : (
      <Alert type="info" showIcon message={t('approval.review.waiting')} />
    );
  } else if (session.status === 'UNDER_REVIEW') {
    stateBlock = <Alert type="success" showIcon message={t('approval.review.completed')} />;
  } else if (session.status === 'CORRECTION_REQUESTED') {
    stateBlock = <Alert type="info" showIcon message={t('approval.correction.hint')} />;
  }

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      {correction ? (
        <Alert
          type="warning"
          showIcon
          message={t('approval.correction.title')}
          description={
            <Space direction="vertical" size={4}>
              <Text>
                <Text strong>{t('approval.correction.reason')}: </Text>
                {correction.reason}
              </Text>
              <Text type="secondary">
                {t('approval.correction.requestedBy')}: {correction.actorName} ·{' '}
                {t(`roles.${correction.actorRole}`)}
              </Text>
            </Space>
          }
          action={
            session.status === 'CORRECTION_REQUESTED' && onOpenWorkspace ? (
              <Button size="small" onClick={onOpenWorkspace}>
                {t('approval.correction.openDataEntry')}
              </Button>
            ) : undefined
          }
        />
      ) : null}

      {stateBlock}

      <SessionDashboard session={session} />

      {reviewRecord ? <ReviewSummary record={reviewRecord} tests={tests} /> : null}
    </Space>
  );
}
