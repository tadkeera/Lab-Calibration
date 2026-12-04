import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/database';
import { calibrationEngine } from '@/domain/calibration/calibrationEngine';
import { dataEntryService } from '@/domain/calibration/dataEntryService';
import { resultsRepository } from '@/domain/calibration/resultsRepository';
import { sessionsRepository } from '@/domain/calibration/sessionsRepository';
import { sessionsService } from '@/domain/calibration/sessionsService';
import { TEST_CODES, type TestCode } from '@/domain/calibration/testDefinitions';
import { currentStep } from '@/domain/calibration/workflow';
import { CRITERIA_SEED } from '@/domain/criteria/seed';
import { criteriaRepository } from '@/domain/criteria/criteriaRepository';
import { criteriaService } from '@/domain/criteria/criteriaService';
import { devicesService } from '@/domain/devices/devicesService';
import { HPLC_METHOD_ID } from '@/domain/methods/seed';
import { ConflictError, PermissionDeniedError } from '@/domain/shared/errors';
import { ENGINEER_ID, MANAGER_ID, actorFor, resetDatabase } from '@/test/database';
import { validSessionData, validTestData } from '@/test/hplcData';
import { createSessionAtStep4, hplc } from '@/test/session';

async function enterAll(sessionId: string): Promise<void> {
  const engineer = await actorFor(ENGINEER_ID);
  const data = validSessionData();
  for (const code of TEST_CODES) {
    await dataEntryService.saveTestData(sessionId, code, data[code], engineer);
  }
}

async function approveMandatoryCriteria(): Promise<void> {
  const manager = await actorFor(MANAGER_ID);
  const current = await criteriaRepository.listCurrent();
  for (const criterion of current.filter((item) => item.mandatory)) {
    await criteriaService.approve(criterion.id, 'Approved for the test', manager);
  }
}

async function verifyCompatibility(deviceId: string): Promise<void> {
  const manager = await actorFor(MANAGER_ID);
  await devicesService.verifyCompatibility(
    deviceId,
    {
      status: 'VERIFIED',
      methodId: HPLC_METHOD_ID,
      note: 'Method reviewed for this instrument',
    },
    manager,
  );
}

describe('calibrationEngine', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('denies the run to a profile without the permission', async () => {
    const { session } = await createSessionAtStep4();
    const manager = await actorFor(MANAGER_ID);
    await expect(calibrationEngine.run(session.id, manager)).rejects.toBeInstanceOf(
      PermissionDeniedError,
    );
  });

  it('refuses to run before the test selection is confirmed', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const device = await devicesService.create(hplc, engineer);
    const session = await sessionsService.create(device.id, engineer);
    await expect(calibrationEngine.run(session.id, engineer)).rejects.toBeInstanceOf(ConflictError);
  });

  it('does not calculate a test without raw data and explains why', async () => {
    const { session } = await createSessionAtStep4();
    const engineer = await actorFor(ENGINEER_ID);
    const summary = await calibrationEngine.run(session.id, engineer);

    expect(summary.calculatedCount).toBe(0);
    expect(summary.overallStatus).toBe('NOT_EVALUATED');
    expect(summary.tests).toHaveLength(9);
    for (const test of summary.tests) {
      expect(test.status).toBe('BLOCKED');
      expect(test.decision).toBe('NOT_EXECUTED');
      expect(test.issues.some((issue) => issue.code === 'NO_DATA')).toBe(true);
    }

    expect(await db.calculated_results.count()).toBe(0);
    expect(await db.calibration_graphs.count()).toBe(0);
    const stored = await sessionsRepository.getById(session.id);
    expect(stored?.status).toBe('IN_PROGRESS');
    expect(stored?.overallStatus).toBe('NOT_EVALUATED');
    expect(stored?.officialDecision).toBe('NONE');
    expect(currentStep(stored?.workflow ?? [])).toBe(4);
  });

  it('runs the nine tests, stores the complete calculation record and keeps the result provisional', async () => {
    const { session } = await createSessionAtStep4();
    const engineer = await actorFor(ENGINEER_ID);
    await enterAll(session.id);
    const readingsBefore = await db.raw_readings.toArray();

    const summary = await calibrationEngine.run(session.id, engineer);
    expect(summary.calculatedCount).toBe(9);
    expect(summary.tests.every((test) => test.status === 'CALCULATED')).toBe(true);
    expect(summary.tests.every((test) => test.decision === 'PASS')).toBe(true);

    // Every mandatory criterion is still pending and the compatibility is unverified.
    expect(summary.overallStatus).toBe('PENDING_REVIEW');
    expect(summary.reasons.some((reason) => reason.en.includes('not approved'))).toBe(true);
    expect(summary.reasons.some((reason) => reason.en.includes('compatibility'))).toBe(true);

    const stored = await sessionsRepository.getById(session.id);
    expect(stored?.status).toBe('CALCULATED');
    expect(stored?.overallStatus).toBe('PENDING_REVIEW');
    expect(stored?.officialDecision).toBe('PROVISIONAL');
    expect(
      stored?.workflow.filter((state) => state.status === 'COMPLETE').map((state) => state.step),
    ).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);

    const tests = await sessionsRepository.listTests(session.id);
    for (const test of tests) {
      expect(test.status).toBe('CALCULATED');
      expect(test.engineVersion).toBe('1.0.0');
      expect(test.formulaVersion).toBe('1.0');
      expect(test.executedBy).toBe(engineer.userId);
    }

    // HPLC-01: 30 readings × 3 parameters + 6 statistics per setpoint.
    const flow = tests.find((test) => test.testCode === 'HPLC-01');
    const flowResults = flow ? await resultsRepository.listResults(flow.id) : [];
    expect(flowResults).toHaveLength(30 * 3 + 6 * 3);
    const deviation = flowResults.find((result) => result.parameterKey === 'FLOW_ABS_DEV_PCT');
    expect(deviation?.criterionSnapshot?.code).toBe('HPLC-01-FLOW-ABS-DEV');
    expect(deviation?.criterionSnapshot?.revision).toBe(1);
    expect(deviation?.criterionSnapshot?.approvalStatus).toBe('PENDING_TECHNICAL_APPROVAL');
    expect(deviation?.outcome).toBe('MEETS');
    expect(deviation?.formulaVersion).toBe('1.0');
    expect(deviation?.engineVersion).toBe('1.0.0');
    expect(deviation?.methodCode).toBe('HPLC-CAL-9T');
    expect(deviation?.methodVersion).toBe('1.0-DRAFT');
    expect(deviation?.scopeKey).toMatch(/^S\d-R\d\d$/);

    // An informational parameter keeps its criterion snapshot and is not evaluated.
    const rsd = flowResults.find((result) => result.parameterKey === 'FLOW_RSD_PCT');
    expect(rsd?.outcome).toBe('NOT_EVALUATED');
    expect(rsd?.criterionSnapshot?.approvalStatus).toBe('NOT_CONFIGURED');

    // HPLC-06 keeps r and R² as two separate results.
    const linearity = tests.find((test) => test.testCode === 'HPLC-06');
    const linearityResults = linearity ? await resultsRepository.listResults(linearity.id) : [];
    const r = linearityResults.find((result) => result.parameterKey === 'PEARSON_R');
    const rSquared = linearityResults.find((result) => result.parameterKey === 'R_SQUARED');
    expect(r?.outcome).toBe('MEETS');
    expect(rSquared?.value).not.toBe(r?.value);
    expect(rSquared?.outcome).toBe('NOT_EVALUATED');

    const graphs = await resultsRepository.listSessionGraphs(session.id);
    expect(graphs.map((graph) => graph.graphKey)).toEqual(
      expect.arrayContaining([
        'FLOW-S1',
        'FLOW-S2',
        'FLOW-S3',
        'LAMP-HOURS',
        'OVEN-TEMPERATURE',
        'RT-PRECISION',
        'AREA-PRECISION',
        'WAVELENGTH-RESPONSE',
        'DETECTOR-CURVE',
        'DETECTOR-RESIDUALS',
        'AUTOSAMPLER-CURVE',
        'AUTOSAMPLER-RESIDUALS',
        'CARRYOVER',
        'GRADIENT-AB',
        'GRADIENT-AC',
        'GRADIENT-AD',
        'GRADIENT-ACTUAL-VS-SET',
        'GRADIENT-DEVIATION',
      ]),
    );
    for (const graph of graphs) {
      expect(graph.engineVersion).toBe('1.0.0');
      expect(graph.spec).toBeTruthy();
    }

    // Raw readings are never modified by a run.
    const readingsAfter = await db.raw_readings.toArray();
    expect(readingsAfter).toEqual(readingsBefore);

    const events = await db.audit_events.where('sessionId').equals(session.id).toArray();
    expect(events.filter((event) => event.action === 'CALCULATE')).toHaveLength(10);
  });

  it('reaches an overall PASS only with approved criteria and verified compatibility', async () => {
    const { session, deviceId } = await createSessionAtStep4();
    const engineer = await actorFor(ENGINEER_ID);
    await enterAll(session.id);
    await approveMandatoryCriteria();
    await verifyCompatibility(deviceId);

    const summary = await calibrationEngine.run(session.id, engineer);
    expect(summary.overallStatus).toBe('PASS');
    expect(summary.reasons).toHaveLength(0);

    const stored = await sessionsRepository.getById(session.id);
    expect(stored?.overallStatus).toBe('PASS');
    // The approval workflow of a later stage turns a provisional result into a decision.
    expect(stored?.officialDecision).toBe('PROVISIONAL');
    expect(stored?.approvalStatus).toBe('NOT_SUBMITTED');
  });

  it('still requires the compatibility review when the criteria are approved', async () => {
    const { session } = await createSessionAtStep4();
    const engineer = await actorFor(ENGINEER_ID);
    await enterAll(session.id);
    await approveMandatoryCriteria();

    const summary = await calibrationEngine.run(session.id, engineer);
    expect(summary.overallStatus).toBe('PENDING_REVIEW');
    expect(summary.reasons).toHaveLength(1);
    expect(summary.reasons[0]?.en).toContain('compatibility');
  });

  it('fails the session when a mandatory limit is not met', async () => {
    const { session, deviceId } = await createSessionAtStep4();
    const engineer = await actorFor(ENGINEER_ID);
    await enterAll(session.id);
    await approveMandatoryCriteria();
    await verifyCompatibility(deviceId);

    // HPLC-03: a reference reading 3.0 °C away from the set point exceeds ±2.0 °C.
    const temperature = validTestData('HPLC-03');
    temperature.readings[0] = {
      rowKey: 'PT-01',
      values: { ...temperature.readings[0]?.values, referenceC: 28 },
    };
    await dataEntryService.saveTestData(session.id, 'HPLC-03', temperature, engineer);

    const summary = await calibrationEngine.run(session.id, engineer);
    const oven = summary.tests.find((test) => test.testCode === 'HPLC-03');
    expect(oven?.decision).toBe('FAIL');
    expect(oven?.reasons[0]?.en).toContain('25 °C setpoint');
    expect(summary.overallStatus).toBe('FAIL');
    expect(summary.reasons[0]?.en).toContain('HPLC-03');
    expect((await sessionsRepository.getById(session.id))?.overallStatus).toBe('FAIL');
  });

  it('blocks only the test whose data are invalid', async () => {
    const { session } = await createSessionAtStep4();
    const engineer = await actorFor(ENGINEER_ID);
    await enterAll(session.id);

    // HPLC-08: a zero high-concentration area makes the carryover undefined.
    const carryover = validTestData('HPLC-08');
    carryover.readings[0] = {
      rowKey: 'SEQ-01',
      values: { ...carryover.readings[0]?.values, peakArea: 0 },
    };
    await dataEntryService.saveTestData(session.id, 'HPLC-08', carryover, engineer);

    const summary = await calibrationEngine.run(session.id, engineer);
    expect(summary.calculatedCount).toBe(8);
    const blocked = summary.tests.find((test) => test.testCode === 'HPLC-08');
    expect(blocked?.status).toBe('BLOCKED');
    expect(
      blocked?.issues.filter((issue) => issue.severity === 'ERROR').map((issue) => issue.code),
    ).toEqual(['DIVISION_BY_ZERO']);
    expect(summary.overallStatus).toBe('PENDING_REVIEW');
    expect(summary.reasons[0]?.en).toContain('HPLC-08');

    const tests = await sessionsRepository.listTests(session.id);
    const carryoverTest = tests.find((test) => test.testCode === 'HPLC-08');
    expect(carryoverTest?.status).toBe('IN_PROGRESS');
    expect(carryoverTest?.decision).toBe('NOT_EXECUTED');
    expect(carryoverTest ? await resultsRepository.listResults(carryoverTest.id) : []).toHaveLength(
      0,
    );

    const stored = await sessionsRepository.getById(session.id);
    expect(stored?.status).toBe('IN_PROGRESS');
    expect(currentStep(stored?.workflow ?? [])).toBe(4);
  });

  it('invalidates the previous calculation when raw data change', async () => {
    const { session } = await createSessionAtStep4();
    const engineer = await actorFor(ENGINEER_ID);
    await enterAll(session.id);
    await calibrationEngine.run(session.id, engineer);
    expect(await db.calculated_results.count()).toBeGreaterThan(0);

    const lamp = validTestData('HPLC-02');
    lamp.readings[0] = {
      rowKey: 'LAMP-01',
      values: { ...lamp.readings[0]?.values, accumulatedHours: 1250 },
    };
    await dataEntryService.saveTestData(session.id, 'HPLC-02', lamp, engineer);

    const tests = await sessionsRepository.listTests(session.id);
    const lampTest = tests.find((test) => test.testCode === 'HPLC-02');
    expect(lampTest?.status).toBe('IN_PROGRESS');
    expect(lampTest?.decision).toBe('NOT_EXECUTED');
    expect(lampTest ? await resultsRepository.listResults(lampTest.id) : []).toHaveLength(0);
    expect(lampTest ? await resultsRepository.listGraphs(lampTest.id) : []).toHaveLength(0);

    const stored = await sessionsRepository.getById(session.id);
    expect(stored?.status).toBe('IN_PROGRESS');
    expect(stored?.overallStatus).toBe('NOT_EVALUATED');
    expect(stored?.officialDecision).toBe('NONE');
    expect(currentStep(stored?.workflow ?? [])).toBe(4);

    // The run recalculates from the new data: 1250 h exceeds the 1000 h limit.
    const summary = await calibrationEngine.run(session.id, engineer);
    const lampSummary = summary.tests.find((test) => test.testCode === 'HPLC-02');
    expect(lampSummary?.decision).toBe('FAIL');
    expect(summary.overallStatus).toBe('FAIL');
  });

  it('applies the criteria revision frozen at test selection, not a later revision', async () => {
    const { session } = await createSessionAtStep4();
    const engineer = await actorFor(ENGINEER_ID);
    await enterAll(session.id);

    // A later revision widens the flow limit to 5 %; the session keeps revision 1.
    const frozen = CRITERIA_SEED.find((criterion) => criterion.code === 'HPLC-01-FLOW-ABS-DEV');
    expect(frozen).toBeDefined();
    await db.acceptance_criteria.put({
      ...frozen!,
      supersededById: 'crit-hplc-01-flow-abs-dev-r2',
    });
    await db.acceptance_criteria.add({
      ...frozen!,
      id: 'crit-hplc-01-flow-abs-dev-r2',
      revision: 2,
      supersedesId: frozen!.id,
      limitValue: 5,
    });

    const summary = await calibrationEngine.run(session.id, engineer);
    const flow = summary.tests.find((test) => test.testCode === 'HPLC-01');
    expect(flow?.decision).toBe('PASS');

    const tests = await sessionsRepository.listTests(session.id);
    const flowTest = tests.find((test) => test.testCode === 'HPLC-01');
    const results = flowTest ? await resultsRepository.listResults(flowTest.id) : [];
    const deviation = results.find((result) => result.parameterKey === 'FLOW_ABS_DEV_PCT');
    expect(deviation?.criterionSnapshot?.revision).toBe(1);
    expect(deviation?.criterionSnapshot?.limitValue).toBe(1);
    expect(deviation?.criterionId).toBe(frozen!.id);
  });

  it('keeps a test pending review when a mandatory criterion has no limit', async () => {
    const { session } = await createSessionAtStep4();
    const engineer = await actorFor(ENGINEER_ID);
    await enterAll(session.id);

    // The lamp limit is withdrawn after the criteria were frozen.
    const lampCriterion = CRITERIA_SEED.find(
      (criterion) => criterion.code === 'HPLC-02-LAMP-HOURS',
    );
    await db.acceptance_criteria.put({ ...lampCriterion!, operator: null, limitValue: null });

    const summary = await calibrationEngine.run(session.id, engineer);
    const lamp = summary.tests.find((test) => test.testCode === 'HPLC-02');
    expect(lamp?.decision).toBe('PENDING_REVIEW');
    expect(summary.overallStatus).toBe('PENDING_REVIEW');
    expect(summary.reasons.some((reason) => reason.en.includes('HPLC-02'))).toBe(true);
  });

  it('produces the same results when it is run again', async () => {
    const { session } = await createSessionAtStep4();
    const engineer = await actorFor(ENGINEER_ID);
    await enterAll(session.id);
    await calibrationEngine.run(session.id, engineer);
    const first = await db.calculated_results.toArray();

    await calibrationEngine.run(session.id, engineer);
    const second = await db.calculated_results.toArray();
    expect(second).toHaveLength(first.length);
    // Everything except the timestamps of the two runs is identical.
    const strip = (results: typeof first) =>
      results.map(({ calculatedAt: _at, criterionSnapshot, ...rest }) => ({
        ...rest,
        criterionSnapshot: criterionSnapshot
          ? { ...criterionSnapshot, snapshotAt: '' }
          : criterionSnapshot,
      }));
    expect(strip(second)).toEqual(strip(first));
  });

  it('records an audit event for every calculated test', async () => {
    const { session } = await createSessionAtStep4();
    const engineer = await actorFor(ENGINEER_ID);
    const data = validSessionData();
    await dataEntryService.saveTestData(session.id, 'HPLC-04', data['HPLC-04'], engineer);

    await calibrationEngine.run(session.id, engineer);
    const events = await db.audit_events.where('sessionId').equals(session.id).toArray();
    const calculated = events.filter(
      (event) => event.action === 'CALCULATE' && event.entity === 'calibration_test',
    );
    expect(calculated).toHaveLength(9);
    const flow = calculated.find(
      (event) => (event.newValue as { status: string }).status === 'CALCULATED',
    );
    expect(flow?.userId).toBe(engineer.userId);
  });

  it('covers every test code with a module that matches the record', async () => {
    const { session } = await createSessionAtStep4();
    const tests = await sessionsRepository.listTests(session.id);
    expect(tests.map((test) => test.testCode)).toEqual(TEST_CODES);
    const codes: readonly TestCode[] = TEST_CODES;
    expect(codes).toHaveLength(9);
  });
});
