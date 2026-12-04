import { useState } from 'react';
import { Alert, Button, Card, Col, Drawer, Empty, Row, Space, Typography } from 'antd';
import { LineChartOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { DecisionTag, OverallStatusTag } from '@/components/status/DomainTags';
import { StatusTag } from '@/components/status/StatusTag';
import { useLanguage } from '@/core/i18n/useLanguage';
import { parseGraphSpec } from '@/domain/calibration/engine/graphSpec';
import { getTestDefinition } from '@/domain/calibration/testDefinitions';
import type {
  CalculatedResult,
  CalibrationGraph,
  CalibrationSession,
  CalibrationTestRecord,
} from '@/domain/calibration/types';
import type { AcceptanceCriterion } from '@/domain/criteria/types';
import { pickText } from '@/domain/shared/localized';
import { CalibrationChart } from '@/features/calibration-data/CalibrationChart';
import { limitLabel, resultValueLabel } from '@/features/calibration-data/resultFormat';
import { TestResultsPanel } from '@/features/calibration-data/TestResultsPanel';
import styles from './Approval.module.css';
import { officialDecisionTone } from './approvalFormat';

const { Text } = Typography;

export interface SessionResultsDashboardProps {
  session: CalibrationSession;
  tests: CalibrationTestRecord[];
  results: CalculatedResult[];
  graphs: CalibrationGraph[];
  criteriaByTest: Map<string, AcceptanceCriterion[]>;
}

/**
 * Values shown on the card of a test: the test-level values that have an acceptance
 * limit, otherwise the statistics, otherwise the first evaluated values.
 */
function keyResults(results: readonly CalculatedResult[]): CalculatedResult[] {
  const evaluated = results.filter((result) => result.criterionSnapshot !== null);
  const testLevel = evaluated.filter((result) => result.scopeKey === null);
  const statistics = evaluated.filter((result) => result.category === 'STATISTIC');
  const source =
    testLevel.length > 0
      ? testLevel
      : statistics.length > 0
        ? statistics
        : evaluated.length > 0
          ? evaluated
          : results;
  return source.slice(0, 4);
}

/**
 * Calibration results dashboard (master prompt, section 21).
 *
 * Overall status with its reasons, the nine test cards with their decision, key
 * calculated values, acceptance limits, graph preview and remarks, and the complete
 * calculation record of each test. Every value shown is read from the stored
 * calculation; nothing is computed or decided here.
 */
export function SessionResultsDashboard({
  session,
  tests,
  results,
  graphs,
  criteriaByTest,
}: SessionResultsDashboardProps) {
  const { t } = useTranslation();
  const lang = useLanguage();
  const [openTestId, setOpenTestId] = useState<string | null>(null);
  const openTest = tests.find((test) => test.id === openTestId) ?? null;

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Card size="small" title={t('approval.dashboard.title')}>
        <Space direction="vertical" size={8} style={{ width: '100%' }}>
          <Space wrap>
            <Text>{t('results.overall')}:</Text>
            <OverallStatusTag status={session.overallStatus} />
            <Text>{t('approval.officialDecision.label')}:</Text>
            <StatusTag
              tone={officialDecisionTone(session.officialDecision)}
              label={t(`approval.officialDecision.${session.officialDecision}`)}
            />
          </Space>
          <Text type="secondary">{t('approval.dashboard.rule')}</Text>
          {session.overallReasons.length > 0 ? (
            <div>
              <Text strong>{t('approval.dashboard.reasons')}</Text>
              <ul className={styles.reasonList}>
                {session.overallReasons.map((reason, index) => (
                  <li key={index}>{pickText(reason, lang)}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </Space>
      </Card>

      <Row gutter={[16, 16]}>
        {tests.map((test) => {
          const definition = getTestDefinition(test.testCode);
          const testResults = results.filter((result) => result.testRecordId === test.id);
          const testGraphs = graphs.filter((graph) => graph.testRecordId === test.id);
          const calculated = test.status === 'CALCULATED' || test.status === 'REVIEWED';
          const preview = testGraphs[0] ? parseGraphSpec(testGraphs[0].spec) : null;
          return (
            <Col xs={24} md={12} xl={8} key={test.id}>
              <Card
                className={styles.testCard}
                size="small"
                title={
                  <Space direction="vertical" size={0}>
                    <Text strong>{test.testCode}</Text>
                    <Text type="secondary">{pickText(definition.name, lang)}</Text>
                  </Space>
                }
                extra={<DecisionTag decision={test.decision} />}
              >
                {!calculated ? (
                  <Text type="secondary">{t('approval.dashboard.notCalculated')}</Text>
                ) : (
                  <Space direction="vertical" size={8} style={{ width: '100%' }}>
                    {keyResults(testResults).length === 0 ? (
                      <Text type="secondary">{t('approval.dashboard.noKeyValues')}</Text>
                    ) : (
                      keyResults(testResults).map((result) => (
                        <div className={styles.keyRow} key={result.id}>
                          <div>
                            <Text>{pickText(result.label, lang)}</Text>
                            {result.scopeLabel ? (
                              <div>
                                <Text type="secondary" style={{ fontSize: 12 }}>
                                  {pickText(result.scopeLabel, lang)}
                                </Text>
                              </div>
                            ) : null}
                          </div>
                          <div className={styles.keyValue}>
                            <Text strong>{resultValueLabel(result, lang)}</Text>
                            <div>
                              <Text type="secondary" style={{ fontSize: 12 }}>
                                {t('approval.dashboard.limit')}:{' '}
                                {limitLabel(result.criterionSnapshot, lang)}
                              </Text>
                            </div>
                          </div>
                        </div>
                      ))
                    )}

                    {test.reasons.length > 0 ? (
                      <ul className={styles.reasonList}>
                        {test.reasons.map((reason, index) => (
                          <li key={index}>
                            <Text type="secondary">{pickText(reason, lang)}</Text>
                          </li>
                        ))}
                      </ul>
                    ) : null}

                    {testGraphs.length > 0 ? (
                      <div className={styles.graphPreview}>
                        {preview ? (
                          <CalibrationChart spec={preview} height={180} preview />
                        ) : (
                          <Alert type="error" showIcon message={t('results.graphInvalid')} />
                        )}
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          {t('approval.dashboard.graphPreview')} · {testGraphs.length}
                        </Text>
                      </div>
                    ) : null}

                    {test.remarks ? (
                      <Text>
                        <Text strong>{t('dataEntry.remarks')}: </Text>
                        {test.remarks}
                      </Text>
                    ) : null}

                    <Button
                      size="small"
                      icon={<LineChartOutlined />}
                      onClick={() => setOpenTestId(test.id)}
                    >
                      {t('approval.dashboard.details')}
                    </Button>
                  </Space>
                )}
              </Card>
            </Col>
          );
        })}
      </Row>

      <Drawer
        open={openTest !== null}
        onClose={() => setOpenTestId(null)}
        width="min(960px, 100vw)"
        destroyOnHidden
        title={
          openTest
            ? `${openTest.testCode} · ${pickText(getTestDefinition(openTest.testCode).name, lang)}`
            : ''
        }
      >
        {openTest ? (
          <TestResultsPanel
            session={session}
            test={openTest}
            results={results.filter((result) => result.testRecordId === openTest.id)}
            graphs={graphs.filter((graph) => graph.testRecordId === openTest.id)}
            criteria={criteriaByTest.get(openTest.testCode) ?? []}
            canEdit={false}
            onEditData={() => undefined}
            onRun={() => undefined}
            running={false}
          />
        ) : (
          <Empty />
        )}
      </Drawer>
    </Space>
  );
}
