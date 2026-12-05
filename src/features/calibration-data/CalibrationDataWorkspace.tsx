import { useMemo, useState } from 'react';
import { App, Button, Card, Col, Empty, Progress, Row, Space, Tabs, Typography } from 'antd';
import { CalculatorOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useLocalUser } from '@/app/providers/LocalUserProvider';
import { StatusTag } from '@/components/status/StatusTag';
import { DecisionTag, TestStatusTag } from '@/components/status/DomainTags';
import { useLanguage } from '@/core/i18n/useLanguage';
import { calibrationEngine } from '@/domain/calibration/calibrationEngine';
import type { EngineIssue } from '@/domain/calibration/engine/types';
import { EDITABLE_SESSION_STATUSES, type CalibrationSession } from '@/domain/calibration/types';
import { getTestDefinition } from '@/domain/calibration/testDefinitions';
import { toErrorMessage } from '@/domain/shared/errors';
import type { LocalizedText } from '@/domain/shared/types';
import { pickText } from '@/domain/shared/localized';
import { hasPermission } from '@/domain/shared/requirePermission';
import styles from './CalibrationDataWorkspace.module.css';
import { TestDataForm } from './TestDataForm';
import { TestResultsPanel } from './TestResultsPanel';
import {
  useFrozenCriteria,
  useSessionGraphs,
  useSessionReadings,
  useSessionResults,
} from './useTestData';

const { Text } = Typography;

interface RunSummary {
  overallStatus: string;
  reasons: LocalizedText[];
  blocked: { testCode: string; issues: EngineIssue[] }[];
}

export interface CalibrationDataWorkspaceProps {
  session: CalibrationSession;
  tests: Parameters<typeof useFrozenCriteria>[0];
  /** Called after a successful run, so the page can keep the workspace open. */
  onCalculated?: () => void;
}

/**
 * Data entry, calculation, statistical analysis, graphs and results of the nine tests.
 *
 * The workspace reads and writes only through the domain services; the form never
 * calculates or decides. Steps 4 to 8 of the workflow are completed by running the
 * calculation for the whole session.
 */
export function CalibrationDataWorkspace({
  session,
  tests,
  onCalculated,
}: CalibrationDataWorkspaceProps) {
  const { t } = useTranslation();
  const lang = useLanguage();
  const { message } = App.useApp();
  const { actor } = useLocalUser();

  const [selected, setSelected] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'data' | 'results'>('data');
  const [running, setRunning] = useState(false);
  const [runSummary, setRunSummary] = useState<RunSummary | null>(null);

  const readings = useSessionReadings(session.id);
  const results = useSessionResults(session.id);
  const graphs = useSessionGraphs(session.id);
  const criteriaByTest = useFrozenCriteria(tests);

  const editable = EDITABLE_SESSION_STATUSES.includes(session.status);
  const canEnter = editable && hasPermission(actor, 'session:enter-data');
  const canCalculate = editable && hasPermission(actor, 'session:calculate');

  const currentTest = useMemo(
    () => (tests ?? []).find((test) => test.testCode === selected) ?? null,
    [tests, selected],
  );

  const run = async () => {
    if (!actor) return;
    setRunning(true);
    try {
      const summary = await calibrationEngine.run(session.id, actor);
      setRunSummary({
        overallStatus: summary.overallStatus,
        reasons: summary.reasons,
        blocked: summary.tests
          .filter((test) => test.status === 'BLOCKED')
          .map((test) => ({ testCode: test.testCode, issues: test.issues })),
      });
      setActiveTab('results');
      onCalculated?.();
      void message.success(t('results.runCompleted'));
    } catch (cause) {
      void message.error(toErrorMessage(cause));
    } finally {
      setRunning(false);
    }
  };

  if (!tests || !readings || !results || !graphs || !criteriaByTest) {
    return <Card loading />;
  }

  const calculatedCount = tests.filter((test) => test.status === 'CALCULATED').length;
  const progress = Math.round((calculatedCount / tests.length) * 100);

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Card size="small">
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          <Space wrap style={{ justifyContent: 'space-between', width: '100%' }}>
            <Space wrap>
              <Text strong>{t('results.progress')}</Text>
              <Progress
                percent={progress}
                style={{ width: 200 }}
                aria-label={t('results.progress')}
              />
              <Text type="secondary">
                {t('results.progressDetail', {
                  calculated: calculatedCount,
                  total: tests.length,
                })}
              </Text>
            </Space>
            <Space wrap>
              <Text>{t('results.overall')}:</Text>
              <StatusTag
                tone={
                  session.overallStatus === 'PASS'
                    ? 'success'
                    : session.overallStatus === 'FAIL'
                      ? 'danger'
                      : 'warning'
                }
                label={t(`sessions.overallStatus.${session.overallStatus}`)}
              />
              <Button
                type="primary"
                icon={<CalculatorOutlined />}
                loading={running}
                disabled={!canCalculate}
                onClick={() => void run()}
              >
                {t('results.run')}
              </Button>
            </Space>
          </Space>
          <Text type="secondary">{t('results.runRule')}</Text>

          {runSummary ? (
            <Card size="small" className={styles.summary}>
              <Space direction="vertical" size={8} style={{ width: '100%' }}>
                <Space wrap>
                  <Text strong>{t('results.lastRun')}:</Text>
                  <StatusTag
                    tone={
                      runSummary.overallStatus === 'PASS'
                        ? 'success'
                        : runSummary.overallStatus === 'FAIL'
                          ? 'danger'
                          : 'warning'
                    }
                    label={t(`sessions.overallStatus.${runSummary.overallStatus}`)}
                  />
                </Space>
                {runSummary.reasons.length > 0 ? (
                  <ul style={{ margin: 0, paddingInlineStart: 20 }}>
                    {runSummary.reasons.map((reason, index) => (
                      <li key={index}>{pickText(reason, lang)}</li>
                    ))}
                  </ul>
                ) : null}
                {runSummary.blocked.map((blocked) => (
                  <div key={blocked.testCode}>
                    <Text type="danger">
                      {blocked.testCode}:{' '}
                      {blocked.issues.map((issue) => pickText(issue.message, lang)).join(' · ')}
                    </Text>
                  </div>
                ))}
              </Space>
            </Card>
          ) : null}
        </Space>
      </Card>

      <Row gutter={[16, 16]}>
        <Col xs={24} lg={7}>
          <Card size="small" title={t('sessions.detail.tests')}>
            <ul className={styles.testList}>
              {tests.map((test) => {
                const definition = getTestDefinition(test.testCode);
                const active = test.testCode === selected;
                return (
                  <li key={test.id}>
                    <button
                      type="button"
                      className={active ? styles.testItemActive : styles.testItem}
                      onClick={() => setSelected(test.testCode)}
                      aria-pressed={active}
                    >
                      <span className={styles.testCode}>{test.testCode}</span>
                      <span className={styles.testName}>{pickText(definition.name, lang)}</span>
                      <span className={styles.testTags}>
                        <TestStatusTag status={test.status} />
                        <DecisionTag decision={test.decision} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>
        </Col>

        <Col xs={24} lg={17}>
          {!currentTest ? (
            <Card size="small">
              <Empty description={t('results.selectTest')} />
            </Card>
          ) : (
            <Tabs
              activeKey={canEnter ? activeTab : 'results'}
              onChange={(key) => setActiveTab(key as 'data' | 'results')}
              items={[
                ...(canEnter
                  ? [
                      {
                        key: 'data',
                        label: `${t('dataEntry.title')} (${t('results.readingsCount', {
                          count: readings.filter(
                            (reading) => reading.testRecordId === currentTest.id,
                          ).length,
                        })})`,
                        children: (
                          <TestDataForm
                            key={currentTest.id}
                            session={session}
                            test={currentTest}
                            readings={readings.filter(
                              (reading) => reading.testRecordId === currentTest.id,
                            )}
                            criteria={criteriaByTest.get(currentTest.testCode) ?? []}
                            editable={editable}
                          />
                        ),
                      },
                    ]
                  : []),
                {
                  key: 'results',
                  label: t('results.title'),
                  children: (
                    <TestResultsPanel
                      session={session}
                      test={currentTest}
                      results={results.filter((result) => result.testRecordId === currentTest.id)}
                      graphs={graphs.filter((graph) => graph.testRecordId === currentTest.id)}
                      criteria={criteriaByTest.get(currentTest.testCode) ?? []}
                      canEdit={canEnter}
                      onEditData={() => setActiveTab('data')}
                      onRun={() => void run()}
                      running={running}
                    />
                  ),
                },
              ]}
            />
          )}
        </Col>
      </Row>
    </Space>
  );
}
