import { useEffect, useState } from 'react';
import { Alert, App, Form, Input, Modal, Space } from 'antd';
import { useTranslation } from 'react-i18next';
import { useLocalUser } from '@/app/providers/LocalUserProvider';
import { devicesService } from '@/domain/devices/devicesService';
import type { Device } from '@/domain/devices/types';
import { ValidationError, toErrorMessage } from '@/domain/shared/errors';

export interface ArchiveDeviceModalProps {
  open: boolean;
  device: Device | null;
  onClose: () => void;
}

interface FormValues {
  reason: string;
}

/** Archives an instrument with a reason. Historical calibration records are kept. */
export function ArchiveDeviceModal({ open, device, onClose }: ArchiveDeviceModalProps) {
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
  }, [open, device, form]);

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
      await devicesService.archive(device.id, values.reason, actor);
      void message.success(t('devices.messages.archived'));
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
      okText={t('devices.archive.confirm')}
      okButtonProps={{ danger: true }}
      cancelText={t('common.cancel')}
      confirmLoading={submitting}
      destroyOnHidden
      title={t('devices.archive.title')}
    >
      <Space direction="vertical" size={12} style={{ width: '100%' }}>
        <Alert type="warning" showIcon message={t('devices.archive.description')} />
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
            name="reason"
            label={t('devices.archive.reason')}
            rules={[{ required: true, min: 5, message: t('devices.archive.reasonHelp') }]}
          >
            <Input.TextArea rows={3} maxLength={500} showCount />
          </Form.Item>
        </Form>
      </Space>
    </Modal>
  );
}
