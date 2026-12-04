import { nowIso } from '@/core/services/clock';
import type { EntityId, ISODateTime } from '@/domain/shared/types';
import type { SessionStepState } from './types';

/**
 * The eleven steps of the calibration workflow (master engineering prompt, section 8).
 *
 * `stage` is the delivery stage in which the step is implemented. Steps of later
 * stages are shown as scheduled; the application never displays a control that does
 * not work.
 */
export const CALIBRATION_WORKFLOW_STEPS = [
  { step: 1, key: 'instrumentVerification', stage: 2 },
  { step: 2, key: 'environmentalVerification', stage: 2 },
  { step: 3, key: 'testSelection', stage: 2 },
  { step: 4, key: 'dataEntry', stage: 3 },
  { step: 5, key: 'runCalibration', stage: 3 },
  { step: 6, key: 'mathematicalCalculations', stage: 3 },
  { step: 7, key: 'statisticalAnalysis', stage: 3 },
  { step: 8, key: 'graphGeneration', stage: 3 },
  { step: 9, key: 'technicalReview', stage: 4 },
  { step: 10, key: 'managerApproval', stage: 4 },
  { step: 11, key: 'certificateGeneration', stage: 5 },
] as const;

export type WorkflowStepKey = (typeof CALIBRATION_WORKFLOW_STEPS)[number]['key'];

export type WorkflowStepDefinition = (typeof CALIBRATION_WORKFLOW_STEPS)[number];

export const WORKFLOW_STEP_COUNT = CALIBRATION_WORKFLOW_STEPS.length;

export function getWorkflowStep(step: number): WorkflowStepDefinition | undefined {
  return CALIBRATION_WORKFLOW_STEPS.find((definition) => definition.step === step);
}

/** A fresh workflow in which every step is pending. */
export function createInitialWorkflow(): SessionStepState[] {
  return CALIBRATION_WORKFLOW_STEPS.map((definition) => ({
    step: definition.step,
    status: 'PENDING' as const,
    completedAt: null,
    completedBy: null,
    completedByName: null,
    note: '',
  }));
}

/** Marks one step as complete. The returned array is a new array. */
export function completeStep(
  workflow: readonly SessionStepState[],
  step: number,
  actor: { userId: EntityId; userName: string },
  note = '',
): SessionStepState[] {
  const now: ISODateTime = nowIso();
  return workflow.map((state) =>
    state.step === step
      ? {
          ...state,
          status: 'COMPLETE',
          completedAt: now,
          completedBy: actor.userId,
          completedByName: actor.userName,
          note,
        }
      : state,
  );
}

/** Resets the given steps to pending, for example when raw data changed after a run. */
export function reopenSteps(
  workflow: readonly SessionStepState[],
  steps: readonly number[],
): SessionStepState[] {
  return workflow.map((state) =>
    steps.includes(state.step)
      ? {
          ...state,
          status: 'PENDING',
          completedAt: null,
          completedBy: null,
          completedByName: null,
          note: '',
        }
      : state,
  );
}

/** Number of the first step that is not complete yet (12 when all are complete). */
export function currentStep(workflow: readonly SessionStepState[]): number {
  const pending = workflow.find((state) => state.status !== 'COMPLETE');
  return pending ? pending.step : WORKFLOW_STEP_COUNT + 1;
}

export function completedStepCount(workflow: readonly SessionStepState[]): number {
  return workflow.filter((state) => state.status === 'COMPLETE').length;
}
