import { useEffect, useState } from 'react';
import {
  Alert,
  App,
  Col,
  Divider,
  Form,
  Input,
  InputNumber,
  Modal,
  Row,
  Select,
  Space,
  Switch,
  Typography,
} from 'antd';
import { useTranslation } from 'react-i18next';
import { useLocalUser } from '@/app/providers/LocalUserProvider';
import { TEST_CODES, getTestDefinition } from '@/domain/calibration/testDefinitions';
import { criteriaService } from '@/domain/criteria/criteriaService';
import type { AcceptanceCriterion, CriterionInput } from '@/domain/criteria/types';
import { ValidationError, toErrorMessage } from '@/domain/shared/errors';
import { pickText } from '@/domain/shared/localized';
import type { CalibrationMethod } from '@/domain/methods/types';
import type { ReferenceDocument } from '@/domain/reference-documents/types';
import { useLanguage } from '@/core/i18n/useLanguage';

const { Text } = Typography;

const NONE = '__NONE__';

export interface CriterionFormModalProps {
  open: boolean;
  mode: 'create' | 'revise';
  /** The revision in force when `mode` is `revise`. */
  criterion: AcceptanceCriterion | null;
  documents: ReferenceDocument[];
  methods: CalibrationMethod[];
  onClose: () => void;
}

interface FormValues {
  code: string;
  testCode: CriterionInput['testCode'];
  parameterKey: string;
  parameterEn: string;
  parameterAr: string;
  descriptionEn: string;
  descriptionAr: string;
  operator: string;
  evaluationMode: CriterionInput['evaluationMode'];
  limitValue: number | null;
  limitMin: number | null;
  limitMax: number | null;
  unit: string;
  scope: CriterionInput['scope'];
  criterionClass: CriterionInput['criterionClass'];
  mandatory: boolean;
  sourceDocumentId: string;
  sourcePages: string;
  sourceSection: string;
  sourceQuote: string;
  transcriptionDocumentId: string;
  transcriptionSection: string;
  origin: CriterionInput['origin'];
  methodId: string;
  ambiguityRefs: string[];
  notes: string;
  reason: string;
}

function initialValues(criterion: AcceptanceCriterion | null): FormValues {
  return {
    code: criterion?.code ?? '',
    testCode: criterion?.testCode ?? 'HPLC-01',
    parameterKey: criterion?.parameterKey ?? '',
    parameterEn: criterion?.parameter.en ?? '',
    parameterAr: criterion?.parameter.ar ?? '',
    descriptionEn: criterion?.description.en ?? '',
    descriptionAr: criterion?.description.ar ?? '',
    operator: criterion ? (criterion.operator ?? NONE) : 'LTE',
    evaluationMode: criterion?.evaluationMode ?? 'DIRECT',
    limitValue: criterion?.limitValue ?? null,
    limitMin: criterion?.limitMin ?? null,
    limitMax: criterion?.limitMax ?? null,
    unit: criterion?.unit ?? '',
    scope: criterion?.scope ?? 'TEST_OVERALL',
    criterionClass: criterion?.criterionClass ?? 'MEASUREMENT_TOLERANCE',
    mandatory: criterion?.mandatory ?? true,
    sourceDocumentId: criterion?.sourceDocumentId ?? '',
    sourcePages: criterion?.sourcePages ?? '',
    sourceSection: criterion?.sourceSection ?? '',
    sourceQuote: criterion?.sourceQuote ?? '',
    transcriptionDocumentId: criterion?.transcriptionDocumentId ?? NONE,
    transcriptionSection: criterion?.transcriptionSection ?? '',
    origin: criterion?.origin ?? 'SOURCE_DOCUMENT',
    methodId: criterion?.methodId ?? '',
    ambiguityRefs: criterion?.ambiguityRefs ?? [],
    notes: criterion?.notes ?? '',
    reason: '',
  };
}

/** Creates a criterion or a new revision of an existing one. */
export function CriterionFormModal({
  open,
  mode,
  criterion,
  documents,
  methods,
  onClose,
}: CriterionFormModalProps) {
  const { t } = useTranslation();
  const lang = useLanguage();
  const { message } = App.useApp();
  const { actor } = useLocalUser();
  const [form] = Form.useForm<FormValues>();
  const [issues, setIssues] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const operator = Form.useWatch('operator', form);

  useEffect(() => {
    if (open) {
      form.setFieldsValue(initialValues(criterion));
      setIssues([]);
      setError(null);
    }
  }, [open, criterion, form]);

  const handleOperatorChange = (value: string) => {
    if (value === NONE) {
      form.setFieldsValue({ limitValue: null, limitMin: null, limitMax: null, mandatory: false });
    } else if (value === 'BETWEEN') {
      form.setFieldsValue({ limitValue: null });
    } else {
      form.setFieldsValue({ limitMin: null, limitMax: null });
    }
  };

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

    const input: CriterionInput = {
      code: values.code,
      testCode: values.testCode,
      parameterKey: values.parameterKey,
      parameterEn: values.parameterEn,
      parameterAr: values.parameterAr.trim().length > 0 ? values.parameterAr : null,
      descriptionEn: values.descriptionEn,
      descriptionAr: values.descriptionAr.trim().length > 0 ? values.descriptionAr : null,
      operator: values.operator === NONE ? null : (values.operator as CriterionInput['operator']),
      evaluationMode: values.evaluationMode,
      limitValue: values.limitValue ?? null,
      limitMin: values.limitMin ?? null,
      limitMax: values.limitMax ?? null,
      unit: values.unit,
      scope: values.scope,
      criterionClass: values.criterionClass,
      mandatory: values.mandatory,
      sourceDocumentId: values.sourceDocumentId,
      sourcePages: values.sourcePages,
      sourceSection: values.sourceSection,
      sourceQuote: values.sourceQuote,
      transcriptionDocumentId:
        values.transcriptionDocumentId === NONE ? null : values.transcriptionDocumentId,
      transcriptionSection:
        values.transcriptionSection.trim().length > 0 ? values.transcriptionSection : null,
      origin: values.origin,
      methodId: values.methodId,
      ambiguityRefs: values.ambiguityRefs ?? [],
      notes: values.notes,
    };

    setSubmitting(true);
    try {
      if (mode === 'create') {
        await criteriaService.create(input, actor);
        void message.success(t('criteria.messages.created'));
      } else if (criterion) {
        await criteriaService.revise(criterion.id, input, values.reason, actor);
        void message.success(t('criteria.messages.revised'));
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
      okText={mode === 'create' ? t('common.create') : t('criteria.actions.createRevision')}
      cancelText={t('common.cancel')}
      confirmLoading={submitting}
      width={860}
      destroyOnHidden
      title={mode === 'create' ? t('criteria.form.titleCreate') : t('criteria.form.titleRevise')}
    >
      <Space direction="vertical" size={12} style={{ width: '100%' }}>
        {mode === 'revise' ? (
          <Alert type="info" showIcon message={t('criteria.form.reviseNotice')} />
        ) : null}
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

        <Form form={form} layout="vertical" requiredMark="optional" scrollToFirstError>
          <Row gutter={16}>
            <Col xs={24} md={8}>
              <Form.Item
                name="code"
                label={t('common.code')}
                rules={[{ required: true, message: t('common.required') }]}
                extra={t('criteria.form.codeHelp')}
              >
                <Input placeholder="HPLC-01-FLOW-ABS-DEV" disabled={mode === 'revise'} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="testCode" label={t('common.test')} rules={[{ required: true }]}>
                <Select
                  options={TEST_CODES.map((code) => ({
                    value: code,
                    label: `${code} — ${pickText(getTestDefinition(code).name, lang)}`,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item
                name="parameterKey"
                label={t('criteria.parameterKey')}
                rules={[{ required: true, message: t('common.required') }]}
                extra={t('criteria.form.parameterKeyHelp')}
              >
                <Input placeholder="FLOW_ABS_DEV_PCT" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item
                name="parameterEn"
                label={`${t('common.parameter')} (EN)`}
                rules={[{ required: true, message: t('common.required') }]}
              >
                <Input />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="parameterAr" label={`${t('common.parameter')} (AR)`}>
                <Input dir="rtl" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item
                name="descriptionEn"
                label={`${t('common.description')} (EN)`}
                rules={[{ required: true, message: t('common.required') }]}
              >
                <Input.TextArea rows={2} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="descriptionAr" label={`${t('common.description')} (AR)`}>
                <Input.TextArea rows={2} dir="rtl" />
              </Form.Item>
            </Col>
          </Row>

          <Divider orientation="left" plain>
            {t('criteria.form.limitSection')}
          </Divider>

          <Row gutter={16}>
            <Col xs={24} md={8}>
              <Form.Item name="operator" label={t('common.operator')}>
                <Select
                  onChange={handleOperatorChange}
                  options={[
                    { value: NONE, label: t('criteria.operator.none') },
                    { value: 'LTE', label: '≤' },
                    { value: 'GTE', label: '≥' },
                    { value: 'LT', label: '<' },
                    { value: 'GT', label: '>' },
                    { value: 'BETWEEN', label: t('criteria.operator.BETWEEN') },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="evaluationMode" label={t('criteria.evaluationMode')}>
                <Select
                  options={['DIRECT', 'ABSOLUTE_DEVIATION', 'PERCENTAGE_DEVIATION'].map((mode) => ({
                    value: mode,
                    label: t(`criteria.evaluation.${mode}`),
                  }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="unit" label={t('common.unit')}>
                <Input placeholder="%" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            {operator === 'BETWEEN' ? (
              <>
                <Col xs={12} md={8}>
                  <Form.Item name="limitMin" label={t('criteria.limitMin')}>
                    <InputNumber style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
                <Col xs={12} md={8}>
                  <Form.Item name="limitMax" label={t('criteria.limitMax')}>
                    <InputNumber style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
              </>
            ) : (
              <Col xs={24} md={8}>
                <Form.Item name="limitValue" label={t('common.limit')}>
                  <InputNumber style={{ width: '100%' }} disabled={operator === NONE} />
                </Form.Item>
              </Col>
            )}
            <Col xs={24} md={8}>
              <Form.Item name="scope" label={t('common.scope')}>
                <Select
                  options={['EACH_READING', 'EACH_SETPOINT', 'TEST_OVERALL'].map((scope) => ({
                    value: scope,
                    label: t(`criteria.scope.${scope}`),
                  }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="criterionClass" label={t('criteria.class')}>
                <Select
                  options={[
                    'MEASUREMENT_TOLERANCE',
                    'MAINTENANCE_THRESHOLD',
                    'METHOD_VALIDATION',
                  ].map((value) => ({ value, label: t(`criteria.class.${value}`) }))}
                />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item
            name="mandatory"
            label={t('criteria.mandatory')}
            valuePropName="checked"
            extra={t('criteria.form.mandatoryHelp')}
          >
            <Switch disabled={operator === NONE} />
          </Form.Item>

          <Divider orientation="left" plain>
            {t('criteria.form.provenanceSection')}
          </Divider>

          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item
                name="sourceDocumentId"
                label={t('criteria.sourceDocument')}
                rules={[{ required: true, message: t('common.required') }]}
              >
                <Select
                  options={documents.map((document) => ({
                    value: document.id,
                    label: `${document.code} — ${document.title}`,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col xs={12} md={6}>
              <Form.Item
                name="sourcePages"
                label={t('criteria.sourcePages')}
                rules={[{ required: true, message: t('common.required') }]}
              >
                <Input placeholder="3–6" />
              </Form.Item>
            </Col>
            <Col xs={12} md={6}>
              <Form.Item name="sourceSection" label={t('criteria.sourceSection')}>
                <Input placeholder="§10" />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item
            name="sourceQuote"
            label={t('criteria.sourceQuote')}
            rules={[{ required: true, message: t('common.required') }]}
            extra={t('criteria.form.sourceQuoteHelp')}
          >
            <Input.TextArea rows={3} />
          </Form.Item>

          <Row gutter={16}>
            <Col xs={24} md={8}>
              <Form.Item name="origin" label={t('common.origin')}>
                <Select
                  options={[
                    'SOURCE_DOCUMENT',
                    'USER_SPECIFIED',
                    'TECHNICAL_INTERPRETATION',
                    'PENDING_DECISION',
                  ].map((origin) => ({ value: origin, label: t(`criteria.origin.${origin}`) }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item
                name="methodId"
                label={t('common.method')}
                rules={[{ required: true, message: t('common.required') }]}
              >
                <Select
                  options={methods.map((method) => ({
                    value: method.id,
                    label: `${method.code} — ${method.version}`,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="ambiguityRefs" label={t('criteria.ambiguityRefs')}>
                <Select mode="tags" tokenSeparators={[',', ' ']} placeholder="AMB-01" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item name="transcriptionDocumentId" label={t('criteria.transcription')}>
                <Select
                  options={[
                    { value: NONE, label: t('common.none') },
                    ...documents.map((document) => ({
                      value: document.id,
                      label: `${document.code} — ${document.title}`,
                    })),
                  ]}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="transcriptionSection" label={t('criteria.transcriptionSection')}>
                <Input placeholder="§10" />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="notes" label={t('common.notes')}>
            <Input.TextArea rows={2} />
          </Form.Item>

          {mode === 'revise' ? (
            <Form.Item
              name="reason"
              label={t('criteria.form.reason')}
              rules={[{ required: true, min: 5, message: t('criteria.form.reasonRequired') }]}
            >
              <Input.TextArea rows={2} placeholder={t('criteria.form.reasonPlaceholder')} />
            </Form.Item>
          ) : (
            <Form.Item name="reason" hidden>
              <Input />
            </Form.Item>
          )}
        </Form>

        <Text type="secondary" style={{ fontSize: 12 }}>
          {t('criteria.form.auditNotice')}
        </Text>
      </Space>
    </Modal>
  );
}
