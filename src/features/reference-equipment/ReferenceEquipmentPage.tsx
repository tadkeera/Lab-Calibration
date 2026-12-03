import { useMemo, useState } from 'react';
import { Alert, App, Button, Card, Form, Input, Modal, Space, Table, Tooltip } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { EditOutlined, PlusOutlined, ToolOutlined } from '@ant-design/icons';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from 'react-i18next';
import { useLocalUser } from '@/app/providers/LocalUserProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { ReferenceEquipmentStatusTag } from '@/components/status/DomainTags';
import { todayIsoDate } from '@/core/services/clock';
import { formatDate } from '@/core/utils/format';
import { referenceEquipmentRepository } from '@/domain/reference-equipment/referenceEquipmentRepository';
import { referenceEquipmentService } from '@/domain/reference-equipment/referenceEquipmentService';
import { effectiveStatus, type ReferenceEquipment } from '@/domain/reference-equipment/types';
import { ValidationError, toErrorMessage } from '@/domain/shared/errors';
import { hasPermission } from '@/domain/shared/requirePermission';
import { ReferenceEquipmentFormModal } from './ReferenceEquipmentFormModal';

interface ReasonState {
  equipment: ReferenceEquipment;
  action: 'out' | 'in';
}

/** Reference equipment registry: thermometers, timers, glassware, reference materials. */
export function ReferenceEquipmentPage() {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const { actor } = useLocalUser();
  const equipment = useLiveQuery(() => referenceEquipmentRepository.list(), [], undefined);
  const canManage = hasPermission(actor, 'reference-equipment:manage');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ReferenceEquipment | null>(null);
  const [reasonState, setReasonState] = useState<ReasonState | null>(null);
  const [reasonForm] = Form.useForm<{ reason: string }>();
  const [submitting, setSubmitting] = useState(false);

  const today = todayIsoDate();

  const columns: ColumnsType<ReferenceEquipment> = useMemo(
    () => [
      {
        title: t('referenceEquipment.fields.name'),
        dataIndex: 'name',
        key: 'name',
        render: (value: string, item) => (
          <Space direction="vertical" size={0}>
            <span>{value}</span>
            <span style={{ fontSize: 12, opacity: 0.7 }}>
              {t(`referenceEquipment.categories.${item.category}`)}
              {item.manufacturer ? ` · ${item.manufacturer}` : ''}
              {item.model ? ` ${item.model}` : ''}
            </span>
          </Space>
        ),
      },
      {
        title: t('referenceEquipment.fields.certificateNumber'),
        dataIndex: 'certificateNumber',
        key: 'certificateNumber',
        render: (value: string) => <span style={{ whiteSpace: 'nowrap' }}>{value}</span>,
      },
      {
        title: t('referenceEquipment.fields.calibratedBy'),
        dataIndex: 'calibratedBy',
        key: 'calibratedBy',
        render: (value: string) => value || '—',
      },
      {
        title: t('referenceEquipment.fields.calibrationDate'),
        dataIndex: 'calibrationDate',
        key: 'calibrationDate',
        render: (value: string | null) => (
          <span style={{ whiteSpace: 'nowrap' }}>{formatDate(value)}</span>
        ),
      },
      {
        title: t('referenceEquipment.fields.expiryDate'),
        dataIndex: 'expiryDate',
        key: 'expiryDate',
        render: (value: string | null) => (
          <span style={{ whiteSpace: 'nowrap' }}>{formatDate(value)}</span>
        ),
      },
      {
        title: t('referenceEquipment.fields.uncertainty'),
        dataIndex: 'uncertainty',
        key: 'uncertainty',
        render: (value: string) => value || '—',
      },
      {
        title: t('common.status'),
        key: 'status',
        render: (_, item) => <ReferenceEquipmentStatusTag status={effectiveStatus(item, today)} />,
      },
      {
        title: t('common.actions'),
        key: 'actions',
        render: (_, item) => (
          <Space style={{ whiteSpace: 'nowrap' }}>
            <Button
              icon={<EditOutlined />}
              disabled={!canManage}
              onClick={() => {
                setEditing(item);
                setFormOpen(true);
              }}
            >
              {t('referenceEquipment.actions.edit')}
            </Button>
            {item.status === 'OUT_OF_SERVICE' ? (
              <Button
                disabled={!canManage}
                onClick={() => {
                  reasonForm.resetFields();
                  setReasonState({ equipment: item, action: 'in' });
                }}
              >
                {t('referenceEquipment.actions.returnToService')}
              </Button>
            ) : (
              <Button
                danger
                disabled={!canManage}
                onClick={() => {
                  reasonForm.resetFields();
                  setReasonState({ equipment: item, action: 'out' });
                }}
              >
                {t('referenceEquipment.actions.outOfService')}
              </Button>
            )}
          </Space>
        ),
      },
    ],
    [t, today, canManage, reasonForm],
  );

  const submitReason = async () => {
    if (!actor || !reasonState) return;
    let values: { reason: string };
    try {
      values = await reasonForm.validateFields();
    } catch {
      return;
    }
    setSubmitting(true);
    try {
      if (reasonState.action === 'out') {
        await referenceEquipmentService.takeOutOfService(
          reasonState.equipment.id,
          values.reason,
          actor,
        );
        void message.success(t('referenceEquipment.messages.outOfService'));
      } else {
        await referenceEquipmentService.returnToService(
          reasonState.equipment.id,
          values.reason,
          actor,
        );
        void message.success(t('referenceEquipment.messages.returned'));
      }
      setReasonState(null);
    } catch (cause) {
      if (cause instanceof ValidationError) {
        void message.error(cause.issues.join(' · '));
      } else {
        void message.error(toErrorMessage(cause));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const expiredCount = (equipment ?? []).filter(
    (item) => effectiveStatus(item, today) === 'EXPIRED',
  ).length;

  return (
    <>
      <PageHeader
        icon={<ToolOutlined />}
        title={t('referenceEquipment.title')}
        subtitle={t('referenceEquipment.subtitle')}
        extra={
          <Tooltip title={canManage ? undefined : t('referenceEquipment.permission.manage')}>
            <span>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                disabled={!canManage}
                onClick={() => {
                  setEditing(null);
                  setFormOpen(true);
                }}
              >
                {t('referenceEquipment.actions.add')}
              </Button>
            </span>
          </Tooltip>
        }
      />

      {expiredCount > 0 ? (
        <Alert
          style={{ marginBottom: 16 }}
          type="error"
          showIcon
          message={t('referenceEquipment.expiredAlert', { expired: expiredCount })}
        />
      ) : null}

      <Card style={{ borderRadius: 14 }}>
        <Table
          rowKey="id"
          columns={columns}
          dataSource={equipment ?? []}
          loading={equipment === undefined}
          pagination={{ pageSize: 10, showSizeChanger: false }}
          locale={{ emptyText: t('referenceEquipment.empty') }}
          scroll={{ x: 1100 }}
        />
      </Card>

      <ReferenceEquipmentFormModal
        open={formOpen}
        equipment={editing}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
      />

      <Modal
        open={reasonState !== null}
        onCancel={() => setReasonState(null)}
        onOk={() => void submitReason()}
        confirmLoading={submitting}
        destroyOnHidden
        title={
          reasonState?.action === 'out'
            ? t('referenceEquipment.actions.outOfService')
            : t('referenceEquipment.actions.returnToService')
        }
        okText={t('common.confirm')}
        cancelText={t('common.cancel')}
      >
        <Form form={reasonForm} layout="vertical" requiredMark="optional">
          <Form.Item
            name="reason"
            label={t('referenceEquipment.reason')}
            rules={[{ required: true, min: 5, message: t('referenceEquipment.reasonHelp') }]}
          >
            <Input.TextArea rows={3} maxLength={500} showCount />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
