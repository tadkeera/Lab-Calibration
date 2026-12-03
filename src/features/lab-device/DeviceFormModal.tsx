import { useEffect, useState } from 'react';
import { Alert, App, Col, Form, Input, Modal, Row, Space } from 'antd';
import { useTranslation } from 'react-i18next';
import { useLocalUser } from '@/app/providers/LocalUserProvider';
import { devicesService } from '@/domain/devices/devicesService';
import {
  DEFAULT_DEVICE_MANUFACTURER,
  DEFAULT_DEVICE_NAME,
  type Device,
  type DeviceInput,
} from '@/domain/devices/types';
import { ValidationError, toErrorMessage } from '@/domain/shared/errors';

export interface DeviceFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  device: Device | null;
  onClose: () => void;
}

/**
 * Add / edit instrument form.
 *
 * The initial configuration is HPLC / PerkinElmer. The model, serial number,
 * instrument ID and SOP number stay empty until an authorized user enters them.
 */
export function DeviceFormModal({ open, mode, device, onClose }: DeviceFormModalProps) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const { actor } = useLocalUser();
  const [form] = Form.useForm<DeviceInput>();
  const [issues, setIssues] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setIssues([]);
    setError(null);
    if (mode === 'edit' && device) {
      form.setFieldsValue({
        name: device.name,
        instrumentType: device.instrumentType,
        manufacturer: device.manufacturer,
        model: device.model,
        serialNumber: device.serialNumber,
        idNumber: device.idNumber,
        sopNumber: device.sopNumber,
      });
    } else {
      form.setFieldsValue({
        name: DEFAULT_DEVICE_NAME,
        instrumentType: 'HPLC',
        manufacturer: DEFAULT_DEVICE_MANUFACTURER,
        model: '',
        serialNumber: '',
        idNumber: '',
        sopNumber: '',
      });
    }
  }, [open, mode, device, form]);

  const handleSubmit = async () => {
    setIssues([]);
    setError(null);
    let values: DeviceInput;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    if (!actor) return;

    setSubmitting(true);
    try {
      if (mode === 'create') {
        await devicesService.create(values, actor);
        void message.success(t('devices.messages.created'));
      } else if (device) {
        await devicesService.update(device.id, values, actor);
        void message.success(t('devices.messages.updated'));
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
      okText={t('common.save')}
      cancelText={t('common.cancel')}
      confirmLoading={submitting}
      width={680}
      destroyOnHidden
      title={mode === 'create' ? t('devices.form.createTitle') : t('devices.form.editTitle')}
    >
      <Space direction="vertical" size={12} style={{ width: '100%' }}>
        <Alert type="info" showIcon message={t('devices.form.hint')} />
        {issues.length > 0 ? (
          <Alert
            type="error"
            showIcon
            message={t('devices.form.validationFailed')}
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

        <Form form={form} layout="vertical" requiredMark="optional">
          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item
                name="name"
                label={t('devices.fields.name')}
                rules={[{ required: true, message: t('common.required') }]}
              >
                <Input maxLength={120} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="instrumentType"
                label={t('devices.fields.instrumentType')}
                rules={[{ required: true, message: t('common.required') }]}
              >
                <Input maxLength={60} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="manufacturer"
                label={t('devices.fields.manufacturer')}
                rules={[{ required: true, message: t('common.required') }]}
              >
                <Input maxLength={120} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="model" label={t('devices.fields.model')}>
                <Input maxLength={120} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="serialNumber" label={t('devices.fields.serialNumber')}>
                <Input maxLength={80} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="idNumber" label={t('devices.fields.idNumber')}>
                <Input maxLength={80} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="sopNumber" label={t('devices.fields.sopNumber')}>
                <Input maxLength={80} />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Space>
    </Modal>
  );
}
