import { useRef, useState, type ChangeEvent } from 'react';
import {
  Alert,
  App,
  Button,
  Col,
  DatePicker,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Table,
  Tooltip,
  Typography,
  type TableColumnsType,
} from 'antd';
import {
  DeleteOutlined,
  DownloadOutlined,
  FileTextOutlined,
  PlusOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import type { Dayjs } from 'dayjs';
import { useTranslation } from 'react-i18next';
import { useLocalUser } from '@/app/providers/LocalUserProvider';
import { DocumentStatusTag } from '@/components/status/DomainTags';
import { StatusTag } from '@/components/status/StatusTag';
import { useLanguage } from '@/core/i18n/useLanguage';
import { formatDate } from '@/core/utils/format';
import { referenceDocumentsService } from '@/domain/reference-documents/referenceDocumentsService';
import type { ReferenceDocument, ReferenceDocumentInput } from '@/domain/reference-documents/types';
import { ValidationError, toErrorMessage } from '@/domain/shared/errors';
import { openAttachment } from '@/features/attachments/openAttachment';
import styles from './SourceDocumentsTab.module.css';

const { Text } = Typography;

export interface SourceDocumentsTabProps {
  documents: ReferenceDocument[];
  loading: boolean;
  canConfigure: boolean;
}

interface DocumentFormValues {
  code: string;
  title: string;
  titleAr: string;
  revision: string;
  language: string;
  pageCount: number | null;
  issuedDate: Dayjs | null;
  effectiveDate: Dayjs | null;
  documentStatus: ReferenceDocumentInput['documentStatus'];
  notes: string;
}

function RemoveFileButton({ document }: { document: ReferenceDocument }) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const { actor } = useLocalUser();
  const [reason, setReason] = useState('');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleConfirm = async () => {
    if (!actor) return;
    setBusy(true);
    try {
      await referenceDocumentsService.removeFile(document.id, reason, actor);
      void message.success(t('documents.messages.fileRemoved'));
      setOpen(false);
      setReason('');
    } catch (error) {
      void message.error(toErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Popconfirm
      open={open}
      onOpenChange={setOpen}
      title={t('documents.removeFile.title')}
      okText={t('common.remove')}
      cancelText={t('common.cancel')}
      okButtonProps={{ danger: true, loading: busy }}
      onConfirm={() => void handleConfirm()}
      description={
        <Input.TextArea
          rows={2}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder={t('documents.removeFile.reasonPlaceholder')}
          style={{ width: 260, marginTop: 8 }}
        />
      }
    >
      <Tooltip title={t('documents.removeFile.tooltip')}>
        <Button
          type="text"
          danger
          icon={<DeleteOutlined />}
          aria-label={t('documents.removeFile.tooltip')}
        />
      </Tooltip>
    </Popconfirm>
  );
}

export function SourceDocumentsTab({ documents, loading, canConfigure }: SourceDocumentsTabProps) {
  const { t } = useTranslation();
  const lang = useLanguage();
  const { message } = App.useApp();
  const { actor } = useLocalUser();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadTargetId, setUploadTargetId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [form] = Form.useForm<DocumentFormValues>();

  const triggerUpload = (documentId: string) => {
    setUploadTargetId(documentId);
    fileInputRef.current?.click();
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !uploadTargetId || !actor) return;
    const targetId = uploadTargetId;
    setUploading(true);
    try {
      await referenceDocumentsService.attachFile(targetId, file, actor);
      void message.success(t('documents.messages.fileAttached', { name: file.name }));
    } catch (error) {
      if (error instanceof ValidationError) {
        void message.error(error.issues.join('; '));
      } else {
        void message.error(toErrorMessage(error));
      }
    } finally {
      setUploading(false);
      setUploadTargetId(null);
    }
  };

  const handleOpen = async (document: ReferenceDocument, mode: 'open' | 'download') => {
    if (!document.attachmentId) return;
    try {
      await openAttachment(document.attachmentId, mode);
    } catch (error) {
      void message.error(toErrorMessage(error));
    }
  };

  const handleCreate = async () => {
    let values: DocumentFormValues;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    if (!actor) return;
    const input: ReferenceDocumentInput = {
      code: values.code,
      title: values.title,
      titleAr: values.titleAr.trim().length > 0 ? values.titleAr : null,
      revision: values.revision,
      language: values.language,
      pageCount: values.pageCount ?? null,
      issuedDate: values.issuedDate ? values.issuedDate.format('YYYY-MM-DD') : null,
      effectiveDate: values.effectiveDate ? values.effectiveDate.format('YYYY-MM-DD') : null,
      documentStatus: values.documentStatus,
      notes: values.notes ?? '',
    };
    try {
      await referenceDocumentsService.create(input, actor);
      void message.success(t('documents.messages.created'));
      setCreateOpen(false);
      form.resetFields();
    } catch (error) {
      void message.error(toErrorMessage(error));
    }
  };

  const columns: TableColumnsType<ReferenceDocument> = [
    {
      title: t('common.code'),
      dataIndex: 'code',
      key: 'code',
      width: 220,
      render: (code: string) => (
        <Text code className="wrap-anywhere">
          {code}
        </Text>
      ),
    },
    {
      title: t('common.title'),
      key: 'title',
      width: 300,
      render: (_, document) => (
        <Space direction="vertical" size={2}>
          <Text strong>
            {lang === 'ar' && document.titleAr ? document.titleAr : document.title}
          </Text>
          <Text type="secondary" style={{ fontSize: 12 }} className={styles.note}>
            {document.notes}
          </Text>
        </Space>
      ),
    },
    {
      title: t('common.revision'),
      dataIndex: 'revision',
      key: 'revision',
      width: 120,
    },
    {
      title: t('common.status'),
      dataIndex: 'documentStatus',
      key: 'documentStatus',
      width: 190,
      render: (status: ReferenceDocument['documentStatus']) => (
        <DocumentStatusTag status={status} />
      ),
    },
    {
      title: t('common.pages'),
      dataIndex: 'pageCount',
      key: 'pageCount',
      width: 90,
      render: (pageCount: number | null) => pageCount ?? '—',
    },
    {
      title: t('common.file'),
      key: 'file',
      width: 260,
      render: (_, document) =>
        document.attachmentId ? (
          <Space direction="vertical" size={2}>
            <Text className="wrap-anywhere">{document.fileName}</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {document.sha256
                ? `SHA-256: ${document.sha256.slice(0, 12)}…`
                : t('documents.hashUnavailable')}
            </Text>
          </Space>
        ) : (
          <StatusTag tone="warning" label={t('documents.notAttached')} />
        ),
    },
    {
      title: t('common.actions'),
      key: 'actions',
      width: 170,
      render: (_, document) => (
        <Space size={4}>
          <Tooltip
            title={
              canConfigure ? t('documents.actions.upload') : t('criteria.permission.configure')
            }
          >
            <span>
              <Button
                type="text"
                icon={<UploadOutlined />}
                loading={uploading && uploadTargetId === document.id}
                disabled={!canConfigure}
                onClick={() => triggerUpload(document.id)}
                aria-label={t('documents.actions.upload')}
              />
            </span>
          </Tooltip>
          <Tooltip title={t('common.open')}>
            <span>
              <Button
                type="text"
                icon={<FileTextOutlined />}
                disabled={!document.attachmentId}
                onClick={() => void handleOpen(document, 'open')}
                aria-label={t('common.open')}
              />
            </span>
          </Tooltip>
          <Tooltip title={t('common.download')}>
            <span>
              <Button
                type="text"
                icon={<DownloadOutlined />}
                disabled={!document.attachmentId}
                onClick={() => void handleOpen(document, 'download')}
                aria-label={t('common.download')}
              />
            </span>
          </Tooltip>
          {document.attachmentId && canConfigure ? <RemoveFileButton document={document} /> : null}
        </Space>
      ),
    },
  ];

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Alert type="info" showIcon message={t('documents.info')} />

      <div className={styles.toolbar}>
        <Text type="secondary">
          {t('documents.count', { total: documents.length, count: documents.length })}
        </Text>
        <Tooltip title={canConfigure ? undefined : t('criteria.permission.configure')}>
          <span>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              disabled={!canConfigure}
              onClick={() => setCreateOpen(true)}
            >
              {t('documents.actions.add')}
            </Button>
          </span>
        </Tooltip>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf"
        className={styles.hiddenInput}
        onChange={(event) => void handleFileChange(event)}
      />

      <Table<ReferenceDocument>
        rowKey="id"
        columns={columns}
        dataSource={documents}
        loading={loading}
        scroll={{ x: 1350 }}
        pagination={false}
        expandable={{
          expandedRowRender: (document) => (
            <Space direction="vertical" size={6}>
              <Space size={24} wrap>
                <Text type="secondary">
                  {t('documents.issuedDate')}: {formatDate(document.issuedDate)}
                </Text>
                <Text type="secondary">
                  {t('documents.effectiveDate')}: {formatDate(document.effectiveDate)}
                </Text>
                <Text type="secondary">
                  {t('common.createdAt')}: {formatDate(document.createdAt)}
                </Text>
                <Text type="secondary">
                  {t('common.createdBy')}: {document.createdByName}
                </Text>
              </Space>
              {document.sha256 ? (
                <Text type="secondary" className="wrap-anywhere" style={{ fontSize: 12 }}>
                  SHA-256: {document.sha256}
                </Text>
              ) : null}
              <Text>{document.notes}</Text>
            </Space>
          ),
        }}
      />

      <Modal
        open={createOpen}
        onCancel={() => setCreateOpen(false)}
        onOk={() => void handleCreate()}
        okText={t('common.create')}
        cancelText={t('common.cancel')}
        title={t('documents.form.title')}
        destroyOnHidden
      >
        <Form
          form={form}
          layout="vertical"
          initialValues={{ language: 'en', documentStatus: 'DRAFT', pageCount: null }}
        >
          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item name="code" label={t('common.code')} rules={[{ required: true }]}>
                <Input placeholder="SOP-HPLC-001" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="revision" label={t('common.revision')} rules={[{ required: true }]}>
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
            <Col xs={12} md={8}>
              <Form.Item name="language" label={t('documents.language')}>
                <Input />
              </Form.Item>
            </Col>
            <Col xs={12} md={8}>
              <Form.Item name="pageCount" label={t('common.pages')}>
                <InputNumber min={1} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="documentStatus" label={t('common.status')}>
                <Select
                  options={['WORKING_TEMPLATE', 'APPROVED', 'DRAFT', 'SUPERSEDED'].map((value) => ({
                    value,
                    label: t(`documents.status.${value}`),
                  }))}
                />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col xs={12} md={12}>
              <Form.Item name="issuedDate" label={t('documents.issuedDate')}>
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col xs={12} md={12}>
              <Form.Item name="effectiveDate" label={t('documents.effectiveDate')}>
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="notes" label={t('common.notes')}>
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>
    </Space>
  );
}
