import { useMemo } from 'react';
import { Alert, Button, Card, Empty, Space, Table, Tabs, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { CalculatorOutlined, EditOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { DecisionTag, TestStatusTag } from '@/components/status/DomainTags';
import { StatusTag } from '@/components/status/StatusTag';
import { useLanguage } from '@/core/i18n/useLanguage';
import { formatDateTime } from '@/core/utils/format';
import { parseGraphSpec } from '@/domain/calibration/engine/graphSpec';
import { getTestModule } from '@/domain/calibration/engine/registry';
import { getTestDefinition } from '@/domain/calibration/testDefinitions';
import type {
  CalculatedResult,
  CalibrationGraph,
  CalibrationSession,
  CalibrationTestRecord,
  ResultOutcome,
} from '@/domain/calibration/types';
import type { AcceptanceCriterion, CriterionSnapshot } from '@/domain/criteria/types';
import { pickText } from '@/domain/shared/localized';
import type { Tone } from '@/theme/tokens';
import { CalibrationChart } from './CalibrationChart';
import { limitLabel, resultValueLabel } from './resultFormat';

const { Text } = Typography;

export interface TestResultsPanelProps {
  session: CalibrationSession;
  test: CalibrationTestRecord;
  results: CalculatedResult[];
  graphs: CalibrationGraph[];
  criteria: AcceptanceCriterion[];
  /** Whether the operator may go back to data entry to correct the raw data. */
  canEdit: boolean;
  onEditData: () => void;
  onRun: () => void;
  running: boolean;
}

const OUTCOME_TONES: Record<ResultOutcome, Tone> = {
  MEETS: 'success',
  DOES_NOT_MEET: 'danger',
  NOT_EVALUATED: 'neutral',
};

/** Snapshot-shaped view of a criterion, used only to display its limit. */
function snapshotOf(criterion: AcceptanceCriterion): CriterionSnapshot {
  return {
    criterionId: criterion.id,
    code: criterion.code,
    revision: criterion.revision,
    parameter: criterion.parameter,
    operator: criterion.operator,
    evaluationMode: criterion.evaluationMode,
    limitValue: criterion.limitValue,
    limitMin: criterion.limitMin,
    limitMax: criterion.limitMax,
    unit: criterion.unit,
    scope: criterion.scope,
    mandatory: criterion.mandatory,
    criterionClass: criterion.criterionClass,
    sourceDocumentCode: criterion.sourceDocumentCode,
    sourceDocumentTitle: criterion.sourceDocumentTitle,
    sourceRevision: criterion.sourceRevision,
    sourcePages: criterion.sourcePages,
    sourceSection: criterion.sourceSection,
    methodCode: criterion.methodCode,
    methodVersion: criterion.methodVersion,
    origin: criterion.origin,
    approvalStatus: criterion.approvalStatus,
    approvedByName: criterion.approvedByName,
    approvalDate: criterion.approvalDate,
    snapshotAt: criterion.createdAt,
  };
}

/**
 * Calculated values, acceptance evaluation, remarks and graphs of one test.
 * Every value shown comes from the stored calculation; nothing is computed here.
 */
export function TestResultsPanel({
  session,
  test,
  results,
  graphs,
  criteria,
  canEdit,
  onEditData,
  onRun,
  running,
}: TestResultsPanelProps) {
  const { t } = useTranslation();
  const lang = useLanguage();
  const module = getTestModule(test.testCode);
  const definition = getTestDefinition(test.testCode);

  const mandatoryPending = criteria.filter(
    (criterion) => criterion.mandatory && criterion.approvalStatus !== 'APPROVED',
  );

  const resultColumns: ColumnsType<CalculatedResult> = [
    {
      title: t('results.columns.parameter'),
      key: 'parameter',
      render: (_value, result) => (
        <Space direction="vertical" size={0}>
          <Text>{pickText(result.label, lang)}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {result.parameterKey} · {result.formula}
          </Text>
        </Space>
      ),
    },
    {
      title: t('results.columns.scope'),
      key: 'scope',
      width: 190,
      render: (_value, result) => (
        <Space direction="vertical" size={0}>
          <Text>{result.scopeLabel ? pickText(result.scopeLabel, lang) : '—'}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {result.scopeKey ?? '—'}
          </Text>
        </Space>
      ),
    },
    {
      title: t('results.columns.value'),
      key: 'value',
      align: 'right',
      render: (_value, result) => <Text strong>{resultValueLabel(result, lang)}</Text>,
    },
    {
      title: t('results.columns.limit'),
      key: 'limit',
      align: 'right',
      render: (_value, result) => (
        <Space direction="vertical" size={0} style={{ alignItems: 'flex-end' }}>
          <Text>{limitLabel(result.criterionSnapshot, lang)}</Text>
          {result.criterionSnapshot ? (
            <Text type="secondary" style={{ fontSize: 12 }}>
              {result.criterionSnapshot.code} · r{result.criterionSnapshot.revision} ·{' '}
              {t(`criteria.status.${result.criterionSnapshot.approvalStatus}`)}
            </Text>
          ) : null}
        </Space>
      ),
    },
    {
      title: t('results.columns.outcome'),
      key: 'outcome',
      width: 150,
      render: (_value, result) =>
        result.criterionSnapshot ? (
          <StatusTag
            tone={OUTCOME_TONES[result.outcome]}
            label={t(`results.outcome.${result.outcome}`)}
          />
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
  ];

  const criterionColumns: ColumnsType<AcceptanceCriterion> = [
    {
      title: t('common.code'),
      key: 'code',
      render: (_value, criterion) => (
        <Space direction="vertical" size={0}>
          <Text strong>{criterion.code}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            r{criterion.revision} · {t(`criteria.status.${criterion.approvalStatus}`)}
          </Text>
        </Space>
      ),
    },
    {
      title: t('common.parameter'),
      key: 'parameter',
      render: (_value, criterion) => pickText(criterion.parameter, lang),
    },
    {
      title: t('common.limit'),
      key: 'limit',
      align: 'right',
      render: (_value, criterion) => limitLabel(snapshotOf(criterion), lang),
    },
    {
      title: t('common.scope'),
      key: 'scope',
      render: (_value, criterion) => t(`criteria.scope.${criterion.scope}`),
    },
    {
      title: t('common.origin'),
      key: 'origin',
      render: (_value, criterion) => t(`criteria.origin.${criterion.origin}`),
    },
    {
      title: t('common.approval'),
      key: 'mandatory',
      render: (_value, criterion) =>
        criterion.mandatory ? t('results.mandatory') : t('results.informational'),
    },
  ];

  const resultRows = useMemo(
    () =>
      [...results].sort((a, b) =>
        `${a.scopeKey ?? ''}|${a.parameterKey}`.localeCompare(
          `${b.scopeKey ?? ''}|${b.parameterKey}`,
        ),
      ),
    [results],
  );

  const hasData = test.status === 'CALCULATED';

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Card size="small">
        <Space direction="vertical" size={8} style={{ width: '100%' }}>
          <Space wrap>
            <Text strong>{test.testCode}</Text>
            <Text>{pickText(definition.name, lang)}</Text>
            <TestStatusTag status={test.status} />
            <DecisionTag decision={test.decision} />
          </Space>
          {hasData && test.executedAt ? (
            <Text type="secondary">
              {t('results.calculatedAt', { date: formatDateTime(test.executedAt) })} ·{' '}
              {t('results.engineVersion')}: {test.engineVersion} · {t('results.formulaVersion')}:{' '}
              {test.formulaVersion}
            </Text>
          ) : null}
          {test.remarks ? (
            <Text>
              <Text strong>{t('dataEntry.remarks')}: </Text>
              {test.remarks}
            </Text>
          ) : null}
        </Space>
      </Card>

      {!hasData ? (
        <Alert
          type="info"
          showIcon
          message={t('results.notCalculated')}
          description={
            <Space direction="vertical" size={8}>
              <Text>{t('results.notCalculatedDescription')}</Text>
              <Space wrap>
                <Button
                  type="primary"
                  icon={<CalculatorOutlined />}
                  loading={running}
                  disabled={!canEdit}
                  onClick={onRun}
                >
                  {t('results.run')}
                </Button>
                {canEdit ? (
                  <Button icon={<EditOutlined />} onClick={onEditData}>
                    {t('results.editData')}
                  </Button>
                ) : null}
              </Space>
            </Space>
          }
        />
      ) : null}

      {hasData && mandatoryPending.length > 0 ? (
        <Alert
          type="warning"
          showIcon
          message={t('results.criteriaPendingTitle')}
          description={
            <ul style={{ margin: 0, paddingInlineStart: 20 }}>
              {mandatoryPending.map((criterion) => (
                <li key={criterion.id}>
                  {criterion.code} — {t(`criteria.status.${criterion.approvalStatus}`)}
                </li>
              ))}
            </ul>
          }
        />
      ) : null}

      {hasData ? (
        <Tabs
          items={[
            {
              key: 'values',
              label: t('results.tabs.values'),
              children: (
                <Table
                  rowKey="id"
                  size="small"
                  bordered
                  columns={resultColumns}
                  dataSource={resultRows}
                  pagination={
                    resultRows.length > 40 ? { pageSize: 40, showSizeChanger: false } : false
                  }
                  scroll={{ x: 'max-content' }}
                />
              ),
            },
            {
              key: 'graphs',
              label: `${t('results.tabs.graphs')} (${graphs.length})`,
              children:
                graphs.length === 0 ? (
                  <Empty description={t('results.noGraphs')} />
                ) : (
                  <Space direction="vertical" size={16} style={{ width: '100%' }}>
                    {graphs.map((graph) => {
                      const spec = parseGraphSpec(graph.spec);
                      return (
                        <Card
                          key={graph.id}
                          size="small"
                          title={pickText(graph.title, lang)}
                          extra={
                            <Text type="secondary">
                              {graph.graphKey} · {t('results.engineVersion')}: {graph.engineVersion}
                            </Text>
                          }
                        >
                          {spec ? (
                            <>
                              <CalibrationChart spec={spec} />
                              {spec.notes.length > 0 ? (
                                <ul style={{ margin: '8px 0 0', paddingInlineStart: 20 }}>
                                  {spec.notes.map((note, index) => (
                                    <li key={index}>
                                      <Text type="secondary">{pickText(note, lang)}</Text>
                                    </li>
                                  ))}
                                </ul>
                              ) : null}
                            </>
                          ) : (
                            <Alert type="error" showIcon message={t('results.graphInvalid')} />
                          )}
                        </Card>
                      );
                    })}
                  </Space>
                ),
            },
            {
              key: 'criteria',
              label: t('results.tabs.criteria'),
              children: (
                <Table
                  rowKey="id"
                  size="small"
                  bordered
                  pagination={false}
                  dataSource={criteria}
                  columns={criterionColumns}
                  scroll={{ x: 'max-content' }}
                />
              ),
            },
            {
              key: 'provenance',
              label: t('results.tabs.provenance'),
              children: (
                <Space direction="vertical" size={4}>
                  <Text>
                    <Text strong>{t('common.method')}: </Text>
                    {results[0]?.methodCode ?? '—'} · {results[0]?.methodVersion ?? '—'}
                  </Text>
                  <Text>
                    <Text strong>{t('results.engineVersion')}: </Text>
                    {test.engineVersion ?? '—'}
                  </Text>
                  <Text>
                    <Text strong>{t('results.formulaVersion')}: </Text>
                    {module.formulaVersion} ({test.testCode})
                  </Text>
                  <Text>
                    <Text strong>{t('results.inputSchemaVersion')}: </Text>
                    {test.inputSchemaVersion}
                  </Text>
                  <Text>
                    <Text strong>{t('common.session')}: </Text>
                    {session.calibrationId}
                  </Text>
                  <Text type="secondary">{t('results.provenanceNote')}</Text>
                </Space>
              ),
            },
          ]}
        />
      ) : null}
    </Space>
  );
}
