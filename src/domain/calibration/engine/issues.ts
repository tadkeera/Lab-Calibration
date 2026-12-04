import { AppError } from '@/domain/shared/errors';
import { localized } from '@/domain/shared/localized';
import type { LocalizedText } from '@/domain/shared/types';
import type { EngineIssue, IssueSeverity } from './types';

/** Builds an engine issue. */
export function issue(
  severity: IssueSeverity,
  code: string,
  message: LocalizedText,
  location: { rowKey?: string | null; fieldKey?: string | null } = {},
): EngineIssue {
  return {
    severity,
    code,
    message,
    rowKey: location.rowKey ?? null,
    fieldKey: location.fieldKey ?? null,
  };
}

/** An issue that blocks the calculation of a test. */
export function error(
  code: string,
  message: LocalizedText,
  location: { rowKey?: string | null; fieldKey?: string | null } = {},
): EngineIssue {
  return issue('ERROR', code, message, location);
}

/** An issue that is reported but does not block the calculation. */
export function warning(
  code: string,
  message: LocalizedText,
  location: { rowKey?: string | null; fieldKey?: string | null } = {},
): EngineIssue {
  return issue('WARNING', code, message, location);
}

/**
 * Joins localized parts (for example a row label and a column label) in both
 * languages. A part without an Arabic translation falls back to its English text.
 */
export function joinText(separator: string, ...parts: readonly LocalizedText[]): LocalizedText {
  return localized(
    parts.map((part) => part.en).join(separator),
    parts.map((part) => part.ar ?? part.en).join(separator),
  );
}

/**
 * Raised by a test module when a calculation cannot be carried out (division by zero,
 * degenerate data). The engine converts it into blocking issues for the test.
 */
export class EngineDataError extends AppError {
  readonly issues: readonly EngineIssue[];

  constructor(issues: readonly EngineIssue[]) {
    super(issues.map((item) => item.message.en).join('; '));
    this.issues = issues;
  }
}
