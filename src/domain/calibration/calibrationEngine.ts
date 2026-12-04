import { db } from '@/core/db/database';
import { nowIso } from '@/core/services/clock';
import { recordAuditEvent } from '@/domain/audit/auditService';
import type { AcceptanceCriterion, CriterionApprovalStatus } from '@/domain/criteria/types';
import type { ActorContext } from '@/domain/identity/types';
import { ConflictError, NotFoundError } from '@/domain/shared/errors';
import { localized } from '@/domain/shared/localized';
import { requirePermission } from '@/domain/shared/requirePermission';
import type { EntityId, ISODateTime, LocalizedText } from '@/domain/shared/types';
import { decideTest, evaluateOverall, type OverallTestState } from './engine/decision';
import {
  buildCriterionSnapshot,
  evaluateParameter,
  type ParameterEvaluation,
} from './engine/evaluate';
import { EngineDataError, error } from './engine/issues';
import { getTestModule } from './engine/registry';
import { hasAnyData } from './engine/structure';
import { ENGINE_VERSION, type EngineIssue, type TestData } from './engine/types';
import type { TestCode } from './testDefinitions';
import {
  CALCULATION_STEPS,
  EDITABLE_SESSION_STATUSES,
  type CalculatedResult,
  type CalibrationGraph,
  type CalibrationSession,
  type CalibrationTestRecord,
  type OverallStatus,
  type TestDecision,
} from './types';
import { completeStep } from './workflow';

/**
 * Scientific calculation engine.
 *
 * `run` is the "RUN CALIBRATION" action. For each of the nine tests it validates the
 * raw data, calculates every value, statistic and graph with the independent module of
 * the test, evaluates the results against the frozen acceptance criteria and stores
 * the complete calculation record: calculated values, formula version, engine version,
 * method revision and an immutable snapshot of every criterion that produced a
 * decision.
 *
 * A test whose data are incomplete or invalid is not calculated. It is reported as
 * blocked, with the reasons, and keeps the status "not executed"; the session can then
 * never reach an overall PASS.
 */

export interface TestRunSummary {
  testCode: TestCode;
  status: 'CALCULATED' | 'BLOCKED';
  decision: TestDecision;
  /** Blocking issues when the test could not be calculated; warnings otherwise. */
  issues: EngineIssue[];
  /** Explanation of a FAIL or PENDING_REVIEW decision. */
  reasons: LocalizedText[];
}

export interface RunSummary {
  sessionId: EntityId;
  tests: TestRunSummary[];
  calculatedCount: number;
  overallStatus: OverallStatus;
  reasons: LocalizedText[];
}

const CRITERIA_NOT_FROZEN = localized(
  'No acceptance criteria are frozen for this test. Confirm the test selection (step 3) again.',
  'لا توجد معايير قبول مجمّدة لهذا الاختبار. أعد تأكيد اختيار الاختبارات (الخطوة 3).',
);

function missingCriterion(id: string): LocalizedText {
  return localized(
    `The frozen acceptance criterion ${id} no longer exists.`,
    `معيار القبول المجمّد ${id} لم يعد موجوداً.`,
  );
}

function criterionNotCalculated(criterion: AcceptanceCriterion): LocalizedText {
  return localized(
    `The mandatory criterion ${criterion.code} has no calculated value in this test.`,
    `المعيار الإلزامي ${criterion.code} لا يقابله أي valor محسوب في هذا الاختبار.`,
  );
}

function blockingIssues(issues: readonly EngineIssue[]): EngineIssue[] {
  return issues.filter((issue) => issue.severity === 'ERROR');
}

async function blockTest(
  session: CalibrationSession,
  test: CalibrationTestRecord,
  data: TestData,
  issues: readonly EngineIssue[],
  actor: ActorContext,
  now: ISODateTime,
): Promise<TestRunSummary> {
  const module = getTestModule(test.testCode);
  await db.calculated_results.where('testRecordId').equals(test.id).delete();
  await db.calibration_graphs.where('testRecordId').equals(test.id).delete();
  await db.calibration_tests.update(test.id, {
    status: hasAnyData(data, module.input) ? 'IN_PROGRESS' : 'NOT_STARTED',
    outcome: 'NOT_EVALUATED',
    decision: 'NOT_EXECUTED',
    reasons: [],
    executedAt: null,
    executedBy: null,
    executedByName: null,
    engineVersion: null,
    formulaVersion: null,
    updatedAt: now,
    updatedBy: actor.userId,
    updatedByName: actor.userName,
  });
  await recordAuditEvent(
    {
      action: 'CALCULATE',
      entity: 'calibration_test',
      entityId: test.id,
      sessionId: session.id,
      deviceId: session.deviceId,
      previousValue: { status: test.status, decision: test.decision },
      newValue: { status: 'BLOCKED', issues: issues.map((issue) => issue.code) },
      reason: 'The test was not calculated: raw data are incomplete or invalid',
    },
    actor,
  );
  return {
    testCode: test.testCode,
    status: 'BLOCKED',
    decision: 'NOT_EXECUTED',
    issues: [...issues],
    reasons: [],
  };
}

async function runTest(
  session: CalibrationSession,
  test: CalibrationTestRecord,
  actor: ActorContext,
  now: ISODateTime,
): Promise<TestRunSummary & { mandatoryApproval: CriterionApprovalStatus[] }> {
  const module = getTestModule(test.testCode);
  const readings = await db.raw_readings.where('testRecordId').equals(test.id).toArray();
  const data: TestData = {
    inputs: test.inputs,
    readings: readings
      .sort((a, b) => a.sequence - b.sequence)
      .map((reading) => ({ rowKey: reading.rowKey, values: reading.values })),
  };

  const stored = (await db.acceptance_criteria.bulkGet(test.criteriaIds)).filter(
    (criterion): criterion is AcceptanceCriterion => criterion !== undefined,
  );
  const issues: EngineIssue[] = [];
  if (test.criteriaIds.length === 0) {
    issues.push(error('CRITERIA_NOT_FROZEN', CRITERIA_NOT_FROZEN));
  } else {
    for (const id of test.criteriaIds) {
      if (!stored.some((criterion) => criterion.id === id)) {
        issues.push(error('CRITERION_MISSING', missingCriterion(id)));
      }
    }
  }
  issues.push(...module.validate(data));
  if (blockingIssues(issues).length > 0) {
    return {
      ...(await blockTest(session, test, data, issues, actor, now)),
      mandatoryApproval: [],
    };
  }

  let calculation;
  try {
    calculation = module.calculate(data, stored);
  } catch (cause) {
    if (!(cause instanceof EngineDataError)) throw cause;
    return {
      ...(await blockTest(session, test, data, cause.issues, actor, now)),
      mandatoryApproval: [],
    };
  }

  const evaluations: ParameterEvaluation[] = calculation.parameters.map((parameter) =>
    evaluateParameter(
      parameter,
      stored.find((criterion) => criterion.parameterKey === parameter.parameterKey) ?? null,
    ),
  );
  const uncovered = stored.filter(
    (criterion) =>
      criterion.mandatory &&
      !calculation.parameters.some(
        (parameter) => parameter.parameterKey === criterion.parameterKey,
      ),
  );
  if (uncovered.length > 0) {
    return {
      ...(await blockTest(
        session,
        test,
        data,
        uncovered.map((criterion) =>
          error('CRITERION_NOT_CALCULATED', criterionNotCalculated(criterion)),
        ),
        actor,
        now,
      )),
      mandatoryApproval: [],
    };
  }

  const decision = decideTest(evaluations);

  // Replace the previous calculation of this test; raw readings are never touched.
  await db.calculated_results.where('testRecordId').equals(test.id).delete();
  await db.calibration_graphs.where('testRecordId').equals(test.id).delete();

  const results: CalculatedResult[] = evaluations.map((evaluation) => {
    const { parameter, criterion } = evaluation;
    return {
      id: `${test.id}::${parameter.parameterKey}::${parameter.scopeKey ?? ''}`,
      sessionId: session.id,
      testRecordId: test.id,
      testCode: test.testCode,
      parameterKey: parameter.parameterKey,
      label: parameter.label,
      category: parameter.category,
      scopeKey: parameter.scopeKey,
      scopeLabel: parameter.scopeLabel,
      value: parameter.value,
      textValue: null,
      unit: parameter.unit,
      formula: parameter.formula,
      formulaVersion: module.formulaVersion,
      methodId: session.methodId,
      methodCode: session.methodCode,
      methodVersion: session.methodVersion,
      criterionId: criterion?.id ?? null,
      criterionSnapshot: criterion ? buildCriterionSnapshot(criterion, now) : null,
      evaluatedValue: evaluation.evaluatedValue,
      outcome: evaluation.outcome,
      note: evaluation.note,
      calculatedAt: now,
      engineVersion: ENGINE_VERSION,
    };
  });
  await db.calculated_results.bulkAdd(results);

  const graphs: CalibrationGraph[] = calculation.graphs.map((graph) => ({
    id: `${test.id}::${graph.graphKey}`,
    sessionId: session.id,
    testRecordId: test.id,
    testCode: test.testCode,
    graphKey: graph.graphKey,
    title: graph.spec.title,
    spec: graph.spec,
    generatedAt: now,
    engineVersion: ENGINE_VERSION,
  }));
  await db.calibration_graphs.bulkAdd(graphs);

  await db.calibration_tests.update(test.id, {
    status: 'CALCULATED',
    outcome: decision.outcome,
    decision: decision.decision,
    reasons: decision.reasons,
    executedAt: now,
    executedBy: actor.userId,
    executedByName: actor.userName,
    engineVersion: ENGINE_VERSION,
    formulaVersion: module.formulaVersion,
    updatedAt: now,
    updatedBy: actor.userId,
    updatedByName: actor.userName,
  });

  await recordAuditEvent(
    {
      action: 'CALCULATE',
      entity: 'calibration_test',
      entityId: test.id,
      sessionId: session.id,
      deviceId: session.deviceId,
      previousValue: { status: test.status, decision: test.decision },
      newValue: {
        status: 'CALCULATED',
        decision: decision.decision,
        outcome: decision.outcome,
        reasons: decision.reasons.map((reason) => reason.en),
        parameters: results.length,
        graphs: graphs.length,
        warnings: calculation.warnings.map((issue) => issue.code),
        engineVersion: ENGINE_VERSION,
        formulaVersion: module.formulaVersion,
        criteria: stored.map((criterion) => `${criterion.code} r${criterion.revision}`),
      },
      reason: 'Run calibration',
    },
    actor,
  );

  return {
    testCode: test.testCode,
    status: 'CALCULATED',
    decision: decision.decision,
    issues: [...calculation.warnings],
    reasons: decision.reasons,
    mandatoryApproval: stored
      .filter((criterion) => criterion.mandatory)
      .map((criterion) => criterion.approvalStatus),
  };
}

export const calibrationEngine = {
  /**
   * Runs the calibration of a session: validates, calculates, evaluates, generates the
   * graphs and stores the complete calculation record. Requires `session:calculate`.
   */
  async run(sessionId: EntityId, actor: ActorContext): Promise<RunSummary> {
    requirePermission(actor, 'session:calculate');

    return db.transaction(
      'rw',
      [
        db.calibration_sessions,
        db.calibration_tests,
        db.raw_readings,
        db.calculated_results,
        db.calibration_graphs,
        db.acceptance_criteria,
        db.devices,
        db.audit_events,
      ],
      async () => {
        const session = await db.calibration_sessions.get(sessionId);
        if (!session) throw new NotFoundError(`Calibration session not found: ${sessionId}`);
        if (!EDITABLE_SESSION_STATUSES.includes(session.status)) {
          throw new ConflictError('The session is closed and can no longer be calculated.');
        }
        for (const step of [1, 2, 3]) {
          if (
            !session.workflow.some((state) => state.step === step && state.status === 'COMPLETE')
          ) {
            throw new ConflictError(
              `Step ${step} must be complete before the calibration can be run.`,
            );
          }
        }

        const device = await db.devices.get(session.deviceId);
        const tests = (
          await db.calibration_tests.where('sessionId').equals(sessionId).toArray()
        ).sort((a, b) => a.sequence - b.sequence);
        const now = nowIso();

        const summaries: (TestRunSummary & { mandatoryApproval: CriterionApprovalStatus[] })[] = [];
        for (const test of tests) {
          summaries.push(await runTest(session, test, actor, now));
        }

        const states: OverallTestState[] = summaries.map((summary) => ({
          testCode: summary.testCode,
          decision: summary.decision,
          mandatoryApproval: summary.mandatoryApproval,
        }));
        const overall = evaluateOverall(states, device?.compatibilityStatus ?? 'UNVERIFIED');
        const calculatedCount = summaries.filter(
          (summary) => summary.status === 'CALCULATED',
        ).length;
        const allCalculated = calculatedCount === tests.length;

        let workflow = session.workflow;
        if (allCalculated) {
          for (const step of CALCULATION_STEPS) {
            workflow = completeStep(workflow, step, actor, `Run calibration · ${now}`);
          }
        }

        const updated: CalibrationSession = {
          ...session,
          workflow,
          status: allCalculated ? 'CALCULATED' : 'IN_PROGRESS',
          overallStatus: overall.overallStatus,
          overallReasons: overall.reasons,
          // Results are provisional until the approval workflow records a decision.
          officialDecision: allCalculated ? 'PROVISIONAL' : 'NONE',
          updatedAt: now,
          updatedBy: actor.userId,
          updatedByName: actor.userName,
        };
        await db.calibration_sessions.put(updated);

        await recordAuditEvent(
          {
            action: 'CALCULATE',
            entity: 'calibration_session',
            entityId: session.id,
            sessionId: session.id,
            deviceId: session.deviceId,
            previousValue: {
              status: session.status,
              overallStatus: session.overallStatus,
              officialDecision: session.officialDecision,
            },
            newValue: {
              status: updated.status,
              overallStatus: updated.overallStatus,
              officialDecision: updated.officialDecision,
              reasons: overall.reasons.map((reason) => reason.en),
              tests: summaries.map((summary) => ({
                testCode: summary.testCode,
                status: summary.status,
                decision: summary.decision,
              })),
            },
            reason: 'Run calibration',
          },
          actor,
        );

        return {
          sessionId,
          tests: summaries.map(({ mandatoryApproval: _approval, ...summary }) => summary),
          calculatedCount,
          overallStatus: overall.overallStatus,
          reasons: overall.reasons,
        };
      },
    );
  },
};
