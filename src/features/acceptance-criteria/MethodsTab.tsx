import { useState } from 'react';
import {
  Alert,
  App,
  Button,
  Col,
  Form,
  Input,
  Modal,
  Row,
  Select,
  Space,
  Table,
  Tooltip,
  Typography,
  type TableColumnsType,
} from 'antd';
import { PlusOutlined, SafetyCertificateOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useLocalUser } from '@/app/providers/LocalUserProvider';
import { MethodStatusTag } from '@/components/status/DomainTags';
import { useLanguage } from '@/core/i18n/useLanguage';
import { formatDateTime } from '@/core/utils/format';
import { methodsService } from '@/domain/methods/methodsService';
import type { CalibrationMethod, CalibrationMethodInput } from '@/domain/methods/types';
import type { ReferenceDocument } from '@/domain/reference-documents/types';
import { toErrorMessage } from '@/domain/shared/errors';

const { Text } = Typography;

export interface MethodsTabProps {
  methods: CalibrationMethod[];
  documents: ReferenceDocument[];
  loading: boolean;
  canConfigure: boolean;
  canApprove: boolean;
}

interface MethodFormValues {
  code: string;
  title: string;
  titleAr: string;
  version: string;
  instrumentType: string;
  applicableManufacturers: string[];
  applicableModels: string[];
  status: CalibrationMethodInput['status'];
  sourceDocumentId: string;
  sourcePages: string;
  notes: string;
}

export function MethodsTab({
  methods,
  documents,
  loading,
  canConfigure,
  canApprove,
}: MethodsTabProps) {
  const { t } = useTranslation();
  const lang = useLanguage();
  const { message } = App.useApp();
  const { actor } = useLocalUser();
  const [createOpen, setCreateOpen] = useState(false);
  const [approveTarget, setApproveTarget] = useState<CalibrationMethod | null>(null);
  const [approvalNote, setApprovalNote] = useState('');
  const [form] = Form.useForm<MethodFormValues>();

  const handleCreate = async () => {
    let values: MethodFormValues;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    if (!actor) return;
    const input: CalibrationMethodInput = {
      code: values.code,
      title: values.title,
      titleAr: values.titleAr.trim().length > 0 ? values.titleAr : null,
      version: values.version,
      instrumentType: values.instrumentType,
      applicableManufacturers: values.applicableManufacturers ?? [],
      applicableModels: values.applicableModels ?? [],
      status: values.status,
      sourceDocumentId: values.sourceDocumentId,
      sourcePages: values.sourcePages,
      notes: values.notes ?? '',
    };
    try {
      await methodsService.create(input, actor);
      void message.success(t('methods.messages.created'));
      setCreateOpen(false);
      form.resetFields();
    } catch (error) {
      void message.error(toErrorMessage(error));
    }
  };

  const handleApprove = async () => {
    if (!actor || !approveTarget) return;
    try {
      await methodsService.approve(approveTarget.id, approvalNote, actor);
      void message.success(t('methods.messages.approved'));
      setApproveTarget(null);
      setApprovalNote('');
    } catch (error) {
      void message.error(toErrorMessage(error));
    }
  };

  const columns: TableColumnsType<CalibrationMethod> = [
    {
      title: t('common.code'),
      dataIndex: 'code',
      key: 'code',
      width: 170,
      render: (code: string) => (
        <Text code className="wrap-anywhere">
          {code}
        </Text>
      ),
    },
    {
      title: t('common.title'),
      key: 'title',
      width: 280,
      render: (_, method) => (
        <Space direction="vertical" size={2}>
          <Text strong>{lang === 'ar' && method.titleAr ? method.titleAr : method.title}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {method.notes}
          </Text>
        </Space>
      ),
    },
    {
      title: t('common.version'),
      dataIndex: 'version',
      key: 'version',
      width: 120,
    },
    {
      title: t('common.status'),
      dataIndex: 'status',
      key: 'status',
      width: 140,
      render: (status: CalibrationMethod['status']) => <MethodStatusTag status={status} />,
    },
    {
      title: t('methods.instrumentType'),
      dataIndex: 'instrumentType',
      key: 'instrumentType',
      width: 130,
    },
    {
      title: t('methods.applicableTo'),
      key: 'applicable',
      width: 230,
      render: (_, method) => (
        <Space direction="vertical" size={0}>
          <Text>{method.applicableManufacturers.join(', ')}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {method.applicableModels.join(', ')}
          </Text>
        </Space>
      ),
    },
    {
      title: t('common.source'),
      key: 'source',
      width: 200,
      render: (_, method) => {
        const document = documents.find((candidate) => candidate.id === method.sourceDocumentId);
        return (
          <Space direction="vertical" size={0}>
            <Text className="wrap-anywhere">{document?.code ?? method.sourceDocumentId}</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {t('criteria.pagesValue', { pages: method.sourcePages })}
            </Text>
          </Space>
        );
      },
    },
    {
      title: t('common.approval'),
      key: 'approval',
      width: 200,
      render: (_, method) =>
        method.status === 'APPROVED' ? (
          <Space direction="vertical" size={0}>
            <Text>{method.approvedByName}</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {formatDateTime(method.approvalDate)}
            </Text>
          </Space>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: t('common.actions'),
      key: 'actions',
      width: 130,
      render: (_, method) =>
        method.status === 'DRAFT' ? (
          <Tooltip
            title={canApprove ? t('methods.actions.approve') : t('criteria.permission.approve')}
          >
            <span>
              <Button
                size="small"
                icon={<SafetyCertificateOutlined />}
                disabled={!canApprove}
                onClick={() => setApproveTarget(method)}
              >
                {t('methods.actions.approve')}
              </Button>
            </span>
          </Tooltip>
        ) : null,
    },
  ];

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Alert type="warning" showIcon message={t('methods.info')} />

      <div
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}
      >
        <Text type="secondary">
          {t('methods.count', { total: methods.length, count: methods.length })}
        </Text>
        <Tooltip title={canConfigure ? undefined : t('criteria.permission.configure')}>
          <span>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              disabled={!canConfigure}
              onClick={() => setCreateOpen(true)}
            >
              {t('methods.actions.add')}
            </Button>
          </span>
        </Tooltip>
      </div>

      <Table<CalibrationMethod>
        rowKey="id"
        columns={columns}
        dataSource={methods}
        loading={loading}
        scroll={{ x: 1450 }}
        pagination={false}
      />

      <Modal
        open={createOpen}
        onCancel={() => setCreateOpen(false)}
        onOk={() => void handleCreate()}
        okText={t('common.create')}
        cancelText={t('common.cancel')}
        title={t('methods.form.title')}
        destroyOnHidden
      >
        <Form
          form={form}
          layout="vertical"
          initialValues={{
            status: 'DRAFT',
            instrumentType: 'HPLC',
            applicableManufacturers: [],
            applicableModels: [],
          }}
        >
          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item name="code" label={t('common.code')} rules={[{ required: true }]}>
                <Input placeholder="HPLC-CAL-9T" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="version" label={t('common.version')} rules={[{ required: true }]}>
                <Input placeholder="1.0" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="title" label={`${t('common.title')} (EN)`} rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="titleAr" label={`${t('common.title')} (AR)`}>
            <Input dir="rtl" />
          </Form.Item>
          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item
                name="instrumentType"
                label={t('methods.instrumentType')}
                rules={[{ required: true }]}
              >
                <Input />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="status" label={t('common.status')}>
                <Select
                  options={['DRAFT', 'APPROVED', 'SUPERSEDED'].map((value) => ({
                    value,
                    label: t(`methods.status.${value}`),
                  }))}
                />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item
            name="applicableManufacturers"
            label={t('methods.manufacturers')}
            rules={[{ required: true, message: t('common.required') }]}
          >
            <Select mode="tags" tokenSeparators={[',']} placeholder="Shimadzu" />
          </Form.Item>
          <Form.Item name="applicableModels" label={t('methods.models')}>
            <Select mode="tags" tokenSeparators={[',']} placeholder="LC-2030 PLUS" />
          </Form.Item>
          <Row gutter={16}>
            <Col xs={24} md={14}>
              <Form.Item
                name="sourceDocumentId"
                label={t('criteria.sourceDocument')}
                rules={[{ required: true }]}
              >
                <Select
                  options={documents.map((document) => ({
                    value: document.id,
                    label: `${document.code} — ${document.title}`,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={10}>
              <Form.Item
                name="sourcePages"
                label={t('criteria.sourcePages')}
                rules={[{ required: true }]}
              >
                <Input placeholder="3–31" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="notes" label={t('common.notes')}>
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={approveTarget !== null}
        onCancel={() => setApproveTarget(null)}
        onOk={() => void handleApprove()}
        okText={t('methods.actions.approve')}
        cancelText={t('common.cancel')}
        title={t('methods.approve.title')}
        destroyOnHidden
      >
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          {approveTarget ? (
            <Text>
              <Text code>{approveTarget.code}</Text> · {approveTarget.version}
            </Text>
          ) : null}
          <Alert type="info" showIcon message={t('criteria.approve.signatureNotice')} />
          <Input.TextArea
            rows={3}
            value={approvalNote}
            onChange={(event) => setApprovalNote(event.target.value)}
            placeholder={t('criteria.approve.notePlaceholder')}
          />
        </Space>
      </Modal>
    </Space>
  );
}
