import { useEffect, useState } from 'react';
import { Alert, App, Form, Input, Modal, Radio, Select, Space } from 'antd';
import { useTranslation } from 'react-i18next';
import { useLocalUser } from '@/app/providers/LocalUserProvider';
import { assessCompatibility } from '@/domain/devices/compatibility';
import { devicesService } from '@/domain/devices/devicesService';
import type { Device } from '@/domain/devices/types';
import type { CalibrationMethod } from '@/domain/methods/types';
import { ValidationError, toErrorMessage } from '@/domain/shared/errors';

export interface CompatibilityReviewModalProps {
  open: boolean;
  device: Device | null;
  methods: CalibrationMethod[];
  onClose: () => void;
}

interface FormValues {
  methodId: string;
  status: 'VERIFIED' | 'NOT_COMPATIBLE' | 'REVIEW_REQUIRED';
  note: string;
}

/**
 * Technical compatibility review of an instrument and a calibration method.
 *
 * The automatic assessment is shown for the selected method, but the decision is
 * always the reviewer's: the application never marks compatibility as verified on
 * its own.
 */
export function CompatibilityReviewModal({
  open,
  device,
  methods,
  onClose,
}: CompatibilityReviewModalProps) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const { actor } = useLocalUser();
  const [form] = Form.useForm<FormValues>();
  const [issues, setIssues] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const selectedMethodId = Form.useWatch('methodId', form);

  useEffect(() => {
    if (!open || !device) return;
    setIssues([]);
    setError(null);
    form.setFieldsValue({
      methodId: device.methodId ?? methods[0]?.id ?? '',
      status: device.compatibilityStatus === 'NOT_COMPATIBLE' ? 'NOT_COMPATIBLE' : 'VERIFIED',
      note: device.compatibilityNote,
    });
  }, [open, device, methods, form]);

  const selectedMethod = methods.find((method) => method.id === selectedMethodId);
  const assessment = device ? assessCompatibility(device, selectedMethod) : null;

  const handleSubmit = async () => {
    setIssues([]);
    setError(null);
    let values: FormValues;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    if (!actor || !device) return;

    setSubmitting(true);
    try {
      await devicesService.verifyCompatibility(device.id, values, actor);
      void message.success(t('devices.messages.reviewed'));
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
      okText={t('devices.compatibility.save')}
      cancelText={t('common.cancel')}
      confirmLoading={submitting}
      width={640}
      destroyOnHidden
      title={t('devices.compatibility.modalTitle')}
    >
      <Space direction="vertical" size={12} style={{ width: '100%' }}>
        <Alert type="warning" showIcon message={t('devices.compatibility.warning')} />
        {assessment && assessment.issues.length > 0 ? (
          <Alert
            type="info"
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
        {issues.length > 0 ? (
          <Alert
            type="error"
            showIcon
            message={
              <ul style={{ margin: 0, paddingInlineStart: 18 }}>
                {issues.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            }
          />
        ) : null}
        {error ? <Alert type="error" showIcon message={error} /> : null}

        <Form form={form} layout="vertical" requiredMark="optional">
          <Form.Item
            name="methodId"
            label={t('devices.compatibility.method')}
            rules={[{ required: true, message: t('common.required') }]}
          >
            <Select
              options={methods.map((method) => ({
                value: method.id,
                label: `${method.code} ${method.version} — ${method.title}`,
              }))}
            />
          </Form.Item>
          <Form.Item name="status" label={t('devices.compatibility.decision')}>
            <Radio.Group>
              <Space direction="vertical">
                <Radio value="VERIFIED">{t('devices.compatibility.status.VERIFIED')}</Radio>
                <Radio value="NOT_COMPATIBLE">
                  {t('devices.compatibility.status.NOT_COMPATIBLE')}
                </Radio>
                <Radio value="REVIEW_REQUIRED">
                  {t('devices.compatibility.status.REVIEW_REQUIRED')}
                </Radio>
              </Space>
            </Radio.Group>
          </Form.Item>
          <Form.Item
            name="note"
            label={t('devices.compatibility.note')}
            rules={[{ required: true, min: 5, message: t('devices.compatibility.noteHelp') }]}
          >
            <Input.TextArea rows={4} maxLength={2000} showCount />
          </Form.Item>
        </Form>
      </Space>
    </Modal>
  );
}
