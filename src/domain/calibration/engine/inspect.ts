import type { TestCode } from '../testDefinitions';
import { EngineDataError } from './issues';
import { getTestModule } from './registry';
import { hasAnyData, validateStructure } from './structure';
import type { EngineIssue, TestData } from './types';

/**
 * Completeness check used by the interface and by the engine.
 *
 * It answers one question without touching the database: can this test be calculated
 * with the data entered so far, and if not, what is missing or impossible?
 */
export interface TestInspection {
  testCode: TestCode;
  /** Whether anything at all has been entered. */
  hasData: boolean;
  /** `true` when no blocking issue was found. */
  ready: boolean;
  issues: EngineIssue[];
  errorCount: number;
  warningCount: number;
}

export function inspectTestData(testCode: TestCode, data: TestData): TestInspection {
  const module = getTestModule(testCode);
  // The structural checks are included in every module's `validate`; they are run
  // here as well so that a missing row is reported even before the module is asked.
  let moduleIssues: EngineIssue[];
  try {
    moduleIssues = module.validate(data);
  } catch (cause) {
    // A module may report an unforeseen data problem by throwing; for the completeness
    // check the same problems are shown as blocking issues instead.
    if (!(cause instanceof EngineDataError)) throw cause;
    moduleIssues = [...cause.issues];
  }
  const issues = [...validateStructure(data, module.input), ...moduleIssues];
  const unique = issues.filter(
    (issue, index) =>
      issues.findIndex(
        (other) =>
          other.code === issue.code &&
          other.rowKey === issue.rowKey &&
          other.fieldKey === issue.fieldKey &&
          other.message.en === issue.message.en,
      ) === index,
  );
  const errorCount = unique.filter((issue) => issue.severity === 'ERROR').length;
  return {
    testCode,
    hasData: hasAnyData(data, module.input),
    ready: errorCount === 0,
    issues: unique,
    errorCount,
    warningCount: unique.length - errorCount,
  };
}
