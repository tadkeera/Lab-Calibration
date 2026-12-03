import { useEffect, useState } from 'react';
import { Alert, App, Col, DatePicker, Form, Input, Modal, Row, Select, Space } from 'antd';
import type { Dayjs } from 'dayjs';
import { useTranslation } from 'react-i18next';
import { useLocalUser } from '@/app/providers/LocalUserProvider';
import { referenceEquipmentService } from '@/domain/reference-equipment/referenceEquipmentService';
import {
  REFERENCE_EQUIPMENT_CATEGORIES,
  type ReferenceEquipment,
  type ReferenceEquipmentCategory,
} from '@/domain/reference-equipment/types';
import { ValidationError, toErrorMessage } from '@/domain/shared/errors';

export interface ReferenceEquipmentFormModalProps {
  open: boolean;
  equipment: ReferenceEquipment | null;
  onClose: () => void;
}

interface FormValues {
  name: string;
  category: ReferenceEquipmentCategory;
  manufacturer: string;
  model: string;
  serialNumber: string;
  idNumber: string;
  certificateNumber: string;
  calibratedBy: string;
  calibrationDate: Dayjs | null;
  expiryDate: Dayjs | null;
  uncertainty: string;
  notes: string;
}

/** Add / edit form for reference equipment. */
export function ReferenceEquipmentFormModal({
  open,
  equipment,
  onClose,
}: ReferenceEquipmentFormModalProps) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const { actor } = useLocalUser();
  const [form] = Form.useForm<FormValues>();
  const [issues, setIssues] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setIssues([]);
    setError(null);
    form.setFieldsValue({
      name: equipment?.name ?? '',
      category: equipment?.category ?? ('THERMOMETER' as const),
      manufacturer: equipment?.manufacturer ?? '',
      model: equipment?.model ?? '',
      serialNumber: equipment?.serialNumber ?? '',
      idNumber: equipment?.idNumber ?? '',
      certificateNumber: equipment?.certificateNumber ?? '',
      calibratedBy: equipment?.calibratedBy ?? '',
      calibrationDate: null,
      expiryDate: null,
      uncertainty: equipment?.uncertainty ?? '',
      notes: equipment?.notes ?? '',
    });
  }, [open, equipment, form]);

  const handleSubmit = async () => {
    setIssues([]);
    setError(null);
    let values: FormValues;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    if (!actor) return;

    const input = {
      ...values,
      calibrationDate: values.calibrationDate ? values.calibrationDate.format('YYYY-MM-DD') : null,
      expiryDate: values.expiryDate ? values.expiryDate.format('YYYY-MM-DD') : null,
    };

    setSubmitting(true);
    try {
      if (equipment) {
        await referenceEquipmentService.update(equipment.id, input, actor);
        void message.success(t('referenceEquipment.messages.updated'));
      } else {
        await referenceEquipmentService.create(input, actor);
        void message.success(t('referenceEquipment.messages.created'));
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
      width={760}
      destroyOnHidden
      title={
        equipment
          ? t('referenceEquipment.form.editTitle')
          : t('referenceEquipment.form.createTitle')
      }
    >
      <Space direction="vertical" size={12} style={{ width: '100%' }}>
        {issues.length > 0 ? (
          <Alert
            type="error"
            showIcon
            message={t('referenceEquipment.form.validationFailed')}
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
                label={t('referenceEquipment.fields.name')}
                rules={[{ required: true, message: t('common.required') }]}
              >
                <Input maxLength={160} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="category"
                label={t('referenceEquipment.fields.category')}
                rules={[{ required: true }]}
              >
                <Select
                  options={REFERENCE_EQUIPMENT_CATEGORIES.map((category) => ({
                    value: category,
                    label: t(`referenceEquipment.categories.${category}`),
                  }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item
                name="certificateNumber"
                label={t('referenceEquipment.fields.certificateNumber')}
                rules={[{ required: true, message: t('common.required') }]}
              >
                <Input maxLength={120} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="calibratedBy" label={t('referenceEquipment.fields.calibratedBy')}>
                <Input maxLength={160} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="uncertainty" label={t('referenceEquipment.fields.uncertainty')}>
                <Input maxLength={160} placeholder="±0.05 °C" />
              </Form.Item>
            </Col>
            <Col xs={12} md={8}>
              <Form.Item
                name="calibrationDate"
                label={t('referenceEquipment.fields.calibrationDate')}
              >
                <DatePicker style={{ width: '100%' }} format="YYYY-MM-DD" />
              </Form.Item>
            </Col>
            <Col xs={12} md={8}>
              <Form.Item name="expiryDate" label={t('referenceEquipment.fields.expiryDate')}>
                <DatePicker style={{ width: '100%' }} format="YYYY-MM-DD" />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="idNumber" label={t('referenceEquipment.fields.idNumber')}>
                <Input maxLength={80} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="manufacturer" label={t('referenceEquipment.fields.manufacturer')}>
                <Input maxLength={120} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="model" label={t('referenceEquipment.fields.model')}>
                <Input maxLength={120} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="serialNumber" label={t('referenceEquipment.fields.serialNumber')}>
                <Input maxLength={80} />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="notes" label={t('referenceEquipment.fields.notes')}>
                <Input.TextArea rows={2} maxLength={2000} />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Space>
    </Modal>
  );
}
