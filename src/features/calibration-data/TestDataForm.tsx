import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Alert,
  App,
  Button,
  Card,
  Checkbox,
  Col,
  Collapse,
  DatePicker,
  Input,
  InputNumber,
  Row,
  Select,
  Space,
  Table,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { SaveOutlined, UndoOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useLocalUser } from '@/app/providers/LocalUserProvider';
import { DecisionTag, TestStatusTag } from '@/components/status/DomainTags';
import { useLanguage } from '@/core/i18n/useLanguage';
import { dataEntryService } from '@/domain/calibration/dataEntryService';
import { inspectTestData } from '@/domain/calibration/engine/inspect';
import { getTestModule } from '@/domain/calibration/engine/registry';
import type {
  ReadingValues,
  TestColumn,
  TestData,
  TestInputField,
  TestModule,
  TestRowDefinition,
} from '@/domain/calibration/engine/types';
import { getTestDefinition } from '@/domain/calibration/testDefinitions';
import type {
  CalibrationSession,
  CalibrationTestRecord,
  RawReading,
} from '@/domain/calibration/types';
import type { AcceptanceCriterion } from '@/domain/criteria/types';
import { toErrorMessage } from '@/domain/shared/errors';
import { pickText } from '@/domain/shared/localized';
import { hasPermission } from '@/domain/shared/requirePermission';
import { TestProcedureCard } from './TestProcedureCard';

const { Text } = Typography;

interface FormState {
  inputs: Record<string, unknown>;
  values: Record<string, ReadingValues>;
  remarks: string;
}

type TableRow =
  | { kind: 'group'; key: string; label: string }
  | { kind: 'row'; key: string; row: TestRowDefinition };

export interface TestDataFormProps {
  session: CalibrationSession;
  test: CalibrationTestRecord;
  readings: RawReading[];
  criteria: AcceptanceCriterion[];
  /** Whether the session still accepts data. */
  editable: boolean;
}

/**
 * Initial form state: stored values, or the template defaults of the form for rows
 * that have never been saved. A stored empty value stays empty.
 */
function initialState(
  module: TestModule,
  test: CalibrationTestRecord,
  readings: RawReading[],
): FormState {
  const byKey = new Map(readings.map((reading) => [reading.rowKey, reading]));
  const inputs: Record<string, unknown> = {};
  for (const field of module.input.fields) {
    const stored = test.inputs[field.key];
    if (stored !== undefined && stored !== null) {
      inputs[field.key] = stored;
    } else if (
      field.type !== 'boolean' &&
      field.defaultValue !== undefined &&
      field.defaultValue !== null
    ) {
      inputs[field.key] = field.defaultValue;
    }
  }

  const values: Record<string, ReadingValues> = {};
  for (const row of module.input.rows) {
    const stored = byKey.get(row.rowKey);
    const rowValues: ReadingValues = { ...row.fixed };
    for (const column of module.input.columns) {
      if (!column.editable) continue;
      const value = stored?.values[column.key];
      if (value !== undefined && value !== null) {
        rowValues[column.key] = value;
      } else if (!stored && column.defaultValue !== undefined && column.defaultValue !== null) {
        rowValues[column.key] = column.defaultValue;
      } else {
        rowValues[column.key] = null;
      }
    }
    values[row.rowKey] = rowValues;
  }

  return { inputs, values, remarks: test.remarks };
}

function columnTitle(column: TestColumn, lang: 'en' | 'ar'): string {
  const label = pickText(column.label, lang);
  return column.unit ? `${label} (${column.unit})` : label;
}

/**
 * Raw data entry form of one test.
 *
 * The form reproduces the measurement structure of the reference: fixed columns are
 * read-only, editable cells accept numbers or text, and calculated columns show the
 * formulas applied to the values entered so far. Nothing is calculated or stored
 * until the operator saves; the calculation itself happens when the calibration is
 * run.
 */
export function TestDataForm({ session, test, readings, criteria, editable }: TestDataFormProps) {
  const { t } = useTranslation();
  const lang = useLanguage();
  const { message } = App.useApp();
  const { actor } = useLocalUser();
  const module = getTestModule(test.testCode);
  const definition = getTestDefinition(test.testCode);

  const [state, setState] = useState<FormState>(() => initialState(module, test, readings));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showMissing, setShowMissing] = useState(false);

  const canSave = editable && hasPermission(actor, 'session:enter-data');

  const data: TestData = useMemo(
    () => ({
      inputs: state.inputs,
      readings: module.input.rows.map((row) => ({
        rowKey: row.rowKey,
        values: { ...row.fixed, ...state.values[row.rowKey] },
      })),
    }),
    [module, state],
  );

  const inspection = useMemo(() => inspectTestData(test.testCode, data), [test.testCode, data]);
  const preview = useMemo(() => module.preview(data, criteria), [module, data, criteria]);

  const problemCells = useMemo(() => {
    const cells = new Set<string>();
    const fields = new Set<string>();
    for (const issue of inspection.issues) {
      if (issue.severity !== 'ERROR' || !issue.fieldKey) continue;
      // A value that is merely missing is only highlighted on request.
      if (issue.code.startsWith('MISSING') && !showMissing) continue;
      if (issue.rowKey) cells.add(`${issue.rowKey}::${issue.fieldKey}`);
      else fields.add(issue.fieldKey);
    }
    return { cells, fields };
  }, [inspection, showMissing]);

  const setInput = (key: string, value: unknown) => {
    setState((previous) => ({ ...previous, inputs: { ...previous.inputs, [key]: value } }));
    setDirty(true);
  };

  const setCell = (rowKey: string, columnKey: string, value: number | string | null) => {
    setState((previous) => ({
      ...previous,
      values: {
        ...previous.values,
        [rowKey]: { ...previous.values[rowKey], [columnKey]: value },
      },
    }));
    setDirty(true);
  };

  const discard = () => {
    setState(initialState(module, test, readings));
    setDirty(false);
  };

  const save = async () => {
    if (!actor) return;
    setSaving(true);
    try {
      const payload = {
        inputs: state.inputs,
        readings: module.input.rows.map((row) => {
          const values: ReadingValues = { ...row.fixed };
          for (const column of module.input.columns) {
            if (!column.editable) continue;
            const value = state.values[row.rowKey]?.[column.key];
            values[column.key] =
              typeof value === 'string' && value.trim() === '' ? null : (value ?? null);
          }
          return { rowKey: row.rowKey, values };
        }),
        remarks: state.remarks,
      };
      await dataEntryService.saveTestData(session.id, test.testCode, payload, actor);
      setDirty(false);
      void message.success(t('dataEntry.saved'));
    } catch (cause) {
      void message.error(toErrorMessage(cause));
    } finally {
      setSaving(false);
    }
  };

  const renderField = (field: TestInputField) => {
    const value = state.inputs[field.key];
    const status = problemCells.fields.has(field.key) ? 'error' : undefined;
    // Every control has a real label: the text is associated with the control by id,
    // so assistive technology and automated tests can address the field by its name.
    const controlId = `test-field-${field.key}`;
    const label = (
      <label htmlFor={controlId}>
        <Text strong>
          {pickText(field.label, lang)}
          {field.unit ? ` (${field.unit})` : ''}
        </Text>
        {field.required ? <span aria-hidden="true"> *</span> : null}
      </label>
    );

    let control: ReactNode;
    switch (field.type) {
      case 'boolean':
        return (
          <Space direction="vertical" size={4}>
            <Checkbox
              checked={value === true}
              disabled={!canSave}
              onChange={(event) => setInput(field.key, event.target.checked)}
            >
              {label}
            </Checkbox>
            {field.help ? <Text type="secondary">{pickText(field.help, lang)}</Text> : null}
          </Space>
        );
      case 'number':
        control = (
          <InputNumber
            id={controlId}
            style={{ width: '100%' }}
            value={typeof value === 'number' ? value : null}
            status={status}
            disabled={!canSave}
            onChange={(next) => setInput(field.key, next)}
          />
        );
        break;
      case 'date':
        control = (
          <DatePicker
            id={controlId}
            style={{ width: '100%' }}
            value={typeof value === 'string' && value ? dayjs(value) : null}
            status={status}
            disabled={!canSave}
            onChange={(date) => setInput(field.key, date ? date.format('YYYY-MM-DD') : null)}
          />
        );
        break;
      case 'textarea':
        control = (
          <Input.TextArea
            id={controlId}
            rows={2}
            maxLength={2000}
            value={typeof value === 'string' ? value : ''}
            status={status}
            disabled={!canSave}
            onChange={(event) => setInput(field.key, event.target.value)}
          />
        );
        break;
      default:
        control = field.options ? (
          <Select
            id={controlId}
            style={{ width: '100%' }}
            value={typeof value === 'string' ? value : undefined}
            status={status}
            disabled={!canSave}
            options={field.options.map((option) => ({
              value: option.value,
              label: pickText(option.label, lang),
            }))}
            onChange={(next) => setInput(field.key, next)}
          />
        ) : (
          <Input
            id={controlId}
            maxLength={200}
            value={typeof value === 'string' ? value : ''}
            status={status}
            disabled={!canSave}
            onChange={(event) => setInput(field.key, event.target.value)}
          />
        );
    }

    return (
      <Space direction="vertical" size={4} style={{ width: '100%' }}>
        {label}
        {control}
        {field.help ? <Text type="secondary">{pickText(field.help, lang)}</Text> : null}
      </Space>
    );
  };

  const totalColumns = module.input.columns.length + module.input.calculatedColumns.length;

  const tableRows: TableRow[] = [];
  let lastGroup: string | null = null;
  for (const row of module.input.rows) {
    if (row.group && row.group.key !== lastGroup) {
      tableRows.push({
        kind: 'group',
        key: `group-${row.group.key}`,
        label: pickText(row.group.label, lang),
      });
      lastGroup = row.group.key;
    }
    tableRows.push({ kind: 'row', key: row.rowKey, row });
  }

  const columns: ColumnsType<TableRow> = [
    ...module.input.columns.map((column, index) => ({
      title: columnTitle(column, lang),
      key: column.key,
      width: column.width,
      onCell: (record: TableRow) =>
        record.kind === 'group' ? { colSpan: index === 0 ? totalColumns : 0 } : {},
      render: (_value: unknown, record: TableRow) => {
        if (record.kind === 'group') {
          return index === 0 ? <Text strong>{record.label}</Text> : null;
        }
        const row = record.row;
        const cellValue = state.values[row.rowKey]?.[column.key] ?? null;
        if (!column.editable) {
          const display = row.display?.[column.key];
          return <Text>{display ? pickText(display, lang) : String(cellValue ?? '—')}</Text>;
        }
        const status = problemCells.cells.has(`${row.rowKey}::${column.key}`) ? 'error' : undefined;
        if (column.kind === 'number') {
          return (
            <InputNumber
              style={{ width: '100%' }}
              controls={false}
              value={typeof cellValue === 'number' ? cellValue : null}
              status={status}
              disabled={!canSave}
              aria-label={`${pickText(row.label, lang)} · ${pickText(column.label, lang)}`}
              onChange={(next) => setCell(row.rowKey, column.key, next)}
            />
          );
        }
        return (
          <Input
            maxLength={200}
            value={typeof cellValue === 'string' ? cellValue : ''}
            status={status}
            disabled={!canSave}
            aria-label={`${pickText(row.label, lang)} · ${pickText(column.label, lang)}`}
            onChange={(event) => setCell(row.rowKey, column.key, event.target.value)}
          />
        );
      },
    })),
    ...module.input.calculatedColumns.map((column) => ({
      title: columnTitle({ ...column, kind: 'text', editable: false, required: false }, lang),
      key: `calc-${column.key}`,
      width: 150,
      onCell: (record: TableRow) => (record.kind === 'group' ? { colSpan: 0 } : {}),
      render: (_value: unknown, record: TableRow) => {
        if (record.kind === 'group') return null;
        return <Text code>{preview.rows[record.row.rowKey]?.[column.key] ?? '—'}</Text>;
      },
    })),
  ];

  const groups = useMemo(() => {
    const seen = new Map<string, string>();
    for (const row of module.input.rows) {
      if (row.group && !seen.has(row.group.key)) {
        seen.set(row.group.key, pickText(row.group.label, lang));
      }
    }
    return seen.size > 0
      ? [...seen.entries()].map(([key, label]) => ({ key, label }))
      : [{ key: 'default', label: t('dataEntry.summary') }];
  }, [module, lang, t]);

  const errorIssues = inspection.issues.filter((issue) => issue.severity === 'ERROR');
  const warningIssues = inspection.issues.filter((issue) => issue.severity === 'WARNING');

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Card size="small" styles={{ body: { paddingBlock: 12 } }}>
        <Space direction="vertical" size={8} style={{ width: '100%' }}>
          <Space wrap>
            <Text strong>{test.testCode}</Text>
            <Text>{pickText(definition.name, lang)}</Text>
            <TestStatusTag status={test.status} />
            <DecisionTag decision={test.decision} />
          </Space>
          <TestProcedureCard testCode={test.testCode} />
        </Space>
      </Card>

      <Card size="small" title={t('dataEntry.inputs')}>
        <Row gutter={[16, 16]}>
          {module.input.fields.map((field) => (
            <Col
              xs={24}
              md={field.type === 'textarea' || field.type === 'boolean' ? 24 : 12}
              key={field.key}
            >
              {renderField(field)}
            </Col>
          ))}
        </Row>
      </Card>

      <Card
        size="small"
        title={pickText(module.input.tableTitle, lang)}
        extra={
          <Button size="small" onClick={() => setShowMissing((value) => !value)}>
            {showMissing ? t('dataEntry.hideMissing') : t('dataEntry.highlightMissing')}
          </Button>
        }
      >
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          <Alert
            type={inspection.ready ? 'success' : 'warning'}
            showIcon
            message={
              inspection.ready
                ? t('dataEntry.ready')
                : t('dataEntry.issuesCount', { count: inspection.errorCount })
            }
            description={
              inspection.ready && !dirty && test.status === 'CALCULATED'
                ? t('dataEntry.calculatedNotice')
                : undefined
            }
          />
          {module.input.columns.some((column) => column.defaultValue !== undefined) ? (
            <Text type="secondary">{t('dataEntry.defaultsNote')}</Text>
          ) : null}

          <Table
            rowKey="key"
            size="small"
            bordered
            columns={columns}
            dataSource={tableRows}
            pagination={false}
            scroll={{ x: 'max-content' }}
          />

          {module.input.summaries.length > 0 ? (
            <Table
              rowKey="key"
              size="small"
              bordered
              pagination={false}
              scroll={{ x: 'max-content' }}
              dataSource={groups}
              columns={[
                {
                  title: t('dataEntry.summary'),
                  key: 'group',
                  render: (_value: unknown, group: { key: string; label: string }) => (
                    <Text strong>{group.label}</Text>
                  ),
                },
                ...module.input.summaries.map((summary) => ({
                  title: summary.unit
                    ? `${pickText(summary.label, lang)} (${summary.unit})`
                    : pickText(summary.label, lang),
                  key: summary.key,
                  render: (_value: unknown, group: { key: string }) => (
                    <Text code>{preview.groups[group.key]?.[summary.key] ?? '—'}</Text>
                  ),
                })),
              ]}
            />
          ) : null}

          {errorIssues.length > 0 || warningIssues.length > 0 ? (
            <Collapse
              size="small"
              items={[
                {
                  key: 'issues',
                  label: t('dataEntry.issueDetails', {
                    errors: errorIssues.length,
                    warnings: warningIssues.length,
                  }),
                  children: (
                    <ul style={{ margin: 0, paddingInlineStart: 20 }}>
                      {inspection.issues.map((issue, index) => (
                        <li
                          key={`${issue.code}-${issue.rowKey ?? ''}-${issue.fieldKey ?? ''}-${index}`}
                        >
                          <Text type={issue.severity === 'ERROR' ? 'danger' : 'warning'}>
                            {pickText(issue.message, lang)}
                          </Text>
                        </li>
                      ))}
                    </ul>
                  ),
                },
              ]}
            />
          ) : null}
        </Space>
      </Card>

      <Card size="small" title={t('dataEntry.remarks')}>
        <Input.TextArea
          rows={2}
          maxLength={2000}
          aria-label={t('dataEntry.remarks')}
          value={state.remarks}
          disabled={!canSave}
          onChange={(event) => {
            setState((previous) => ({ ...previous, remarks: event.target.value }));
            setDirty(true);
          }}
        />
      </Card>

      <Space wrap>
        <Button
          type="primary"
          icon={<SaveOutlined />}
          disabled={!canSave || !dirty}
          loading={saving}
          onClick={() => void save()}
        >
          {t('dataEntry.save')}
        </Button>
        <Button icon={<UndoOutlined />} disabled={!dirty || saving} onClick={discard}>
          {t('dataEntry.discard')}
        </Button>
        {dirty ? <Text type="warning">{t('dataEntry.unsaved')}</Text> : null}
        {!canSave ? <Text type="secondary">{t('dataEntry.readOnly')}</Text> : null}
      </Space>
    </Space>
  );
}
