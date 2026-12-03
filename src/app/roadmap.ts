/**
 * Delivery roadmap.
 *
 * The master engineering prompt defines 21 implementation phases. They are grouped
 * into six delivery stages; each stage ends with a quality gate, a push to the
 * repository and an approval request to the project owner.
 */
export interface StageInfo {
  stage: number;
  /** Phases of the master engineering prompt covered by the stage. */
  phases: string;
}

export const STAGES: readonly StageInfo[] = [
  { stage: 1, phases: '1–6' },
  { stage: 2, phases: '7–8' },
  { stage: 3, phases: '9–12' },
  { stage: 4, phases: '13–15' },
  { stage: 5, phases: '16–18' },
  { stage: 6, phases: '19–21' },
] as const;
