import { useEffect, useState } from 'react';
import { Alert, App, Form, Input, Modal, Space, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { useLocalUser } from '@/app/providers/LocalUserProvider';
import { criteriaService } from '@/domain/criteria/criteriaService';
import type { AcceptanceCriterion } from '@/domain/criteria/types';
import { ValidationError, toErrorMessage } from '@/domain/shared/errors';
import type { ReferenceDocument } from '@/domain/reference-documents/types';

const { Text } = Typography;

export interface CriterionApprovalModalProps {
  open: boolean;
  mode: 'approve' | 'withdraw';
  criterion: AcceptanceCriterion | null;
  documents: ReferenceDocument[];
  onClose: () => void;
}

interface FormValues {
  note: string;
}

/** Approves a criterion revision or withdraws an existing approval. */
export function CriterionApprovalModal({
  open,
  mode,
  criterion,
  documents,
  onClose,
}: CriterionApprovalModalProps) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const { actor } = useLocalUser();
  const [form] = Form.useForm<FormValues>();
  const [issues, setIssues] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      form.resetFields();
      setIssues([]);
      setError(null);
    }
  }, [open, criterion, form]);

  const sourceDocument = documents.find((document) => document.id === criterion?.sourceDocumentId);
  const sourceNotApproved =
    !sourceDocument || sourceDocument.documentStatus !== 'APPROVED' || !sourceDocument.attachmentId;

  const handleSubmit = async () => {
    setIssues([]);
    setError(null);
    let values: FormValues;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    if (!actor || !criterion) return;

    setSubmitting(true);
    try {
      if (mode === 'approve') {
        await criteriaService.approve(criterion.id, values.note ?? '', actor);
        void message.success(t('criteria.messages.approved'));
      } else {
        await criteriaService.withdrawApproval(criterion.id, values.note ?? '', actor);
        void message.success(t('criteria.messages.withdrawn'));
      }
      onClose();
    } catch (cause) {
      if (cause instanceof ValidationError) {
        setIssues([...cause.issues]);
      } else {
        setError(toErrorMessage(cause));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      onOk={() => void handleSubmit()}
      okText={mode === 'approve' ? t('criteria.actions.approve') : t('criteria.actions.withdraw')}
      cancelText={t('common.cancel')}
      confirmLoading={submitting}
      okButtonProps={{ danger: mode === 'withdraw' }}
      destroyOnHidden
      title={mode === 'approve' ? t('criteria.approve.title') : t('criteria.withdraw.title')}
    >
      <Space direction="vertical" size={12} style={{ width: '100%' }}>
        {criterion ? (
          <Text>
            <Text code>{criterion.code}</Text> ·{' '}
            {t('criteria.revision', { revision: criterion.revision })}
          </Text>
        ) : null}

        {mode === 'approve' && sourceNotApproved ? (
          <Alert type="warning" showIcon message={t('criteria.approve.sourceWarning')} />
        ) : null}

        <Alert type="info" showIcon message={t('criteria.approve.signatureNotice')} />

        {issues.length > 0 ? (
          <Alert
            type="error"
            showIcon
            message={t('criteria.form.validationFailed')}
            description={
              <ul style={{ margin: 0, paddingInlineStart: 18 }}>
                {issues.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            }
          />
        ) : null}
        {error ? <Alert type="error" showIcon message={error} /> : null}

        <Form form={form} layout="vertical">
          <Form.Item
            name="note"
            label={mode === 'approve' ? t('criteria.approvalNote') : t('common.reason')}
            rules={
              mode === 'withdraw'
                ? [{ required: true, min: 5, message: t('criteria.form.reasonRequired') }]
                : []
            }
          >
            <Input.TextArea rows={3} placeholder={t('criteria.approve.notePlaceholder')} />
          </Form.Item>
        </Form>
      </Space>
    </Modal>
  );
}
