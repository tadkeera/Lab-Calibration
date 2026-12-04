import { localized } from '@/domain/shared/localized';
import type { LocalizedText } from '@/domain/shared/types';
import { decimalFromRaw } from './decimal';
import { error, joinText, warning } from './issues';
import type {
  EngineIssue,
  NumericBounds,
  ReadingValues,
  TestColumn,
  TestData,
  TestInputDefinition,
  TestInputField,
  TestReading,
  TestRowDefinition,
} from './types';

/**
 * Checks that apply to every test: the measurement structure (rows, columns and
 * non-measurement inputs), the type of each value and sanity bounds that catch
 * typing errors. Test-specific rules live in the test modules.
 */

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TEXT_MAX_LENGTH = 200;
const TEXTAREA_MAX_LENGTH = 2000;

export function isEmpty(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.trim().length === 0;
  return false;
}

function isValidDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function boundsMessage(bounds: NumericBounds): LocalizedText | null {
  if (bounds.gt !== undefined) {
    return localized(
      `the value must be greater than ${bounds.gt}`,
      `يجب أن تكون القيمة أكبر من ${bounds.gt}`,
    );
  }
  if (bounds.gte !== undefined) {
    return localized(
      `the value must be at least ${bounds.gte}`,
      `يجب ألا تقل القيمة عن ${bounds.gte}`,
    );
  }
  if (bounds.lte !== undefined) {
    return localized(
      `the value must not exceed ${bounds.lte}`,
      `يجب ألا تتجاوز القيمة ${bounds.lte}`,
    );
  }
  return null;
}

/** A value that violates the sanity bounds, or `null` when it is acceptable. */
export function boundsViolation(value: number, bounds: NumericBounds): boolean {
  if (bounds.gt !== undefined && !(value > bounds.gt)) return true;
  if (bounds.gte !== undefined && !(value >= bounds.gte)) return true;
  if (bounds.lte !== undefined && !(value <= bounds.lte)) return true;
  return false;
}

function validateCell(
  row: TestRowDefinition,
  column: TestColumn,
  values: ReadingValues,
): EngineIssue[] {
  const location = { rowKey: row.rowKey, fieldKey: column.key };
  const where = joinText(' · ', row.label, column.label);
  const value = values[column.key];

  if (!column.editable) {
    const fixed = row.fixed[column.key];
    if (fixed === undefined) return [];
    const matches =
      typeof fixed === 'number' ? decimalFromRaw(value)?.eq(fixed) === true : value === fixed;
    if (!matches) {
      return [
        error(
          'STRUCTURE_MISMATCH',
          localized(
            `${where.en}: this value is fixed by the measurement structure (${fixed}).`,
            `${where.ar}: هذه القيمة ثابتة في بنية القياس (${fixed}).`,
          ),
          location,
        ),
      ];
    }
    return [];
  }

  if (isEmpty(value)) {
    if (!column.required) return [];
    return [
      error(
        'MISSING_VALUE',
        localized(`${where.en}: a value is required.`, `${where.ar}: القيمة مطلوبة.`),
        location,
      ),
    ];
  }

  if (column.kind === 'number') {
    const numeric = decimalFromRaw(value);
    if (numeric === null) {
      return [
        error(
          'INVALID_NUMBER',
          localized(`${where.en}: enter a valid number.`, `${where.ar}: أدخل رقماً صحيحاً.`),
          location,
        ),
      ];
    }
    const violation = boundsMessage(column);
    if (violation && boundsViolation(numeric.toNumber(), column)) {
      return [error('IMPOSSIBLE_VALUE', joinText(': ', where, violation), location)];
    }
    return [];
  }

  if (typeof value !== 'string') {
    return [
      error(
        'INVALID_TEXT',
        localized(`${where.en}: enter text.`, `${where.ar}: أدخل نصاً.`),
        location,
      ),
    ];
  }
  if (value.trim().length > TEXT_MAX_LENGTH) {
    return [
      error(
        'TEXT_TOO_LONG',
        localized(
          `${where.en}: the text must not exceed ${TEXT_MAX_LENGTH} characters.`,
          `${where.ar}: يجب ألا يتجاوز النص ${TEXT_MAX_LENGTH} حرفاً.`,
        ),
        location,
      ),
    ];
  }
  return [];
}

function validateField(field: TestInputField, inputs: Record<string, unknown>): EngineIssue[] {
  const location = { fieldKey: field.key };
  const value = inputs[field.key];

  if (isEmpty(value) && field.type !== 'boolean') {
    if (!field.required) return [];
    return [
      error(
        'MISSING_INPUT',
        localized(
          `${field.label.en}: a value is required.`,
          `${field.label.ar ?? field.label.en}: القيمة مطلوبة.`,
        ),
        location,
      ),
    ];
  }

  switch (field.type) {
    case 'boolean': {
      if (value === undefined || value === null) {
        return field.required
          ? [
              error(
                'MISSING_INPUT',
                localized(
                  `${field.label.en}: this confirmation is required.`,
                  `${field.label.ar ?? field.label.en}: هذا التأكيد مطلوب.`,
                ),
                location,
              ),
            ]
          : [];
      }
      if (typeof value !== 'boolean') {
        return [
          error(
            'INVALID_INPUT',
            localized(
              `${field.label.en}: enter yes or no.`,
              `${field.label.ar ?? field.label.en}: أدخل نعم أو لا.`,
            ),
            location,
          ),
        ];
      }
      if (field.mustBeTrue && !value) {
        return [
          error(
            'CONFIRMATION_REQUIRED',
            localized(
              `${field.label.en}: this confirmation must be ticked before the test can be calculated.`,
              `${field.label.ar ?? field.label.en}: يجب تأكيد هذا البند قبل حساب الاختبار.`,
            ),
            location,
          ),
        ];
      }
      return [];
    }
    case 'number': {
      const numeric = decimalFromRaw(value as number | string | null);
      if (numeric === null) {
        return [
          error(
            'INVALID_NUMBER',
            localized(
              `${field.label.en}: enter a valid number.`,
              `${field.label.ar ?? field.label.en}: أدخل رقماً صحيحاً.`,
            ),
            location,
          ),
        ];
      }
      const violation = boundsMessage(field);
      if (violation && boundsViolation(numeric.toNumber(), field)) {
        return [error('IMPOSSIBLE_VALUE', joinText(': ', field.label, violation), location)];
      }
      return [];
    }
    case 'date': {
      if (typeof value !== 'string' || !isValidDate(value)) {
        return [
          error(
            'INVALID_DATE',
            localized(
              `${field.label.en}: enter a date in the format YYYY-MM-DD.`,
              `${field.label.ar ?? field.label.en}: أدخل تاريخاً بالصيغة YYYY-MM-DD.`,
            ),
            location,
          ),
        ];
      }
      return [];
    }
    case 'text':
    case 'textarea': {
      if (typeof value !== 'string') {
        return [
          error(
            'INVALID_INPUT',
            localized(
              `${field.label.en}: enter text.`,
              `${field.label.ar ?? field.label.en}: أدخل نصاً.`,
            ),
            location,
          ),
        ];
      }
      const limit = field.type === 'textarea' ? TEXTAREA_MAX_LENGTH : TEXT_MAX_LENGTH;
      if (value.trim().length > limit) {
        return [
          error(
            'TEXT_TOO_LONG',
            localized(
              `${field.label.en}: the text must not exceed ${limit} characters.`,
              `${field.label.ar ?? field.label.en}: يجب ألا يتجاوز النص ${limit} حرفاً.`,
            ),
            location,
          ),
        ];
      }
      if (field.options && !field.options.some((option) => option.value === value)) {
        return [
          error(
            'INVALID_OPTION',
            localized(
              `${field.label.en}: choose one of the listed options.`,
              `${field.label.ar ?? field.label.en}: اختر أحد الخيارات المدرجة.`,
            ),
            location,
          ),
        ];
      }
      return [];
    }
  }
}

/** Reads the entered rows in structure order and applies the fixed values. */
export function canonicalReadings(
  input: TestInputDefinition,
  readings: readonly TestReading[],
): Map<string, ReadingValues> {
  const byKey = new Map(readings.map((reading) => [reading.rowKey, reading]));
  const result = new Map<string, ReadingValues>();
  for (const row of input.rows) {
    const stored = byKey.get(row.rowKey);
    result.set(row.rowKey, { ...(stored?.values ?? {}), ...row.fixed });
  }
  return result;
}

/** Structural, type and sanity checks that apply to every test. */
export function validateStructure(data: TestData, input: TestInputDefinition): EngineIssue[] {
  const issues: EngineIssue[] = [];
  const knownRows = new Map(input.rows.map((row) => [row.rowKey, row]));

  if (data.readings.length === 0) {
    issues.push(
      error(
        'NO_DATA',
        localized(
          'No readings have been entered for this test.',
          'لم يتم إدخال أي قراءات لهذا الاختبار.',
        ),
      ),
    );
  }

  const seen = new Set<string>();
  for (const reading of data.readings) {
    if (!knownRows.has(reading.rowKey)) {
      issues.push(
        error(
          'UNKNOWN_ROW',
          localized(
            `Row "${reading.rowKey}" is not part of the measurement structure.`,
            `الصف "${reading.rowKey}" ليس جزءاً من بنية القياس.`,
          ),
          { rowKey: reading.rowKey },
        ),
      );
      continue;
    }
    if (seen.has(reading.rowKey)) {
      issues.push(
        error(
          'DUPLICATE_ROW',
          localized(
            `Row "${reading.rowKey}" is present more than once.`,
            `الصف "${reading.rowKey}" مكرر.`,
          ),
          { rowKey: reading.rowKey },
        ),
      );
      continue;
    }
    seen.add(reading.rowKey);
  }

  const byKey = new Map(data.readings.map((reading) => [reading.rowKey, reading]));
  for (const row of input.rows) {
    const reading = byKey.get(row.rowKey);
    if (!reading) {
      if (data.readings.length > 0) {
        issues.push(
          error(
            'MISSING_ROW',
            localized(
              `${row.label.en}: this reading is missing.`,
              `${row.label.ar}: هذه القراءة مفقودة.`,
            ),
            { rowKey: row.rowKey },
          ),
        );
      }
      continue;
    }
    for (const column of input.columns) {
      issues.push(...validateCell(row, column, reading.values));
    }
  }

  const inputs = data.inputs ?? {};
  for (const field of input.fields) {
    issues.push(...validateField(field, inputs));
  }
  for (const key of Object.keys(inputs)) {
    if (!input.fields.some((field) => field.key === key)) {
      issues.push(
        warning(
          'UNKNOWN_INPUT',
          localized(
            `Input "${key}" is not part of this test and is ignored.`,
            `المدخل "${key}" ليس جزءاً من هذا الاختبار وتم تجاهله.`,
          ),
          { fieldKey: key },
        ),
      );
    }
  }
  return issues;
}

/** Whether anything at all has been entered for a test. */
export function hasAnyData(data: TestData, input: TestInputDefinition): boolean {
  if (Object.values(data.inputs ?? {}).some((value) => !isEmpty(value) && value !== false)) {
    return true;
  }
  const editable = input.columns.filter((column) => column.editable).map((column) => column.key);
  return data.readings.some((reading) => editable.some((key) => !isEmpty(reading.values[key])));
}
