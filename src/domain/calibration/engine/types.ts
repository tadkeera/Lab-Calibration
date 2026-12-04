import type { LocalizedText } from '@/domain/shared/types';
import type { AcceptanceCriterion } from '@/domain/criteria/types';
import type { Decimal } from './decimal';
import type { ResultCategory, RawReadingValue } from '../types';
import type { TestCode } from '../testDefinitions';

/**
 * Contracts of the scientific calculation engine.
 *
 * A test module describes the measurement structure of one test (non-measurement
 * inputs, table columns and rows), validates the entered data and calculates every
 * value, statistic and graph. The modules are pure functions: they never touch the
 * database, the clock or the interface, so the same input always produces the same
 * output.
 *
 * Acceptance limits are never defined in a module. They are read from the acceptance
 * criteria registry and passed in, so a limit always keeps its source, revision and
 * approval status.
 */

/** Version of the calculation engine recorded with every calculated result. */
export const ENGINE_VERSION = '1.0.0';

export type FieldType = 'text' | 'textarea' | 'number' | 'date' | 'boolean';

/** Sanity bounds for numeric inputs. They catch typing errors, never acceptance. */
export interface NumericBounds {
  /** Value must be strictly greater than this bound. */
  gt?: number;
  /** Value must be greater than or equal to this bound. */
  gte?: number;
  /** Value must be less than or equal to this bound. */
  lte?: number;
}

/** A non-measurement input of a test (identifier, date, condition, confirmation). */
export interface TestInputField extends NumericBounds {
  key: string;
  label: LocalizedText;
  type: FieldType;
  unit?: string;
  required: boolean;
  /** Value proposed by the form when no value has been stored yet. */
  defaultValue?: string | number | boolean | null;
  help?: LocalizedText;
  options?: readonly { value: string; label: LocalizedText }[];
  /** A required confirmation that must be ticked before the test can be calculated. */
  mustBeTrue?: boolean;
}

export type ColumnKind = 'number' | 'text';

/** A column of the raw-reading table. */
export interface TestColumn extends NumericBounds {
  key: string;
  label: LocalizedText;
  kind: ColumnKind;
  unit?: string;
  /** Fixed columns are part of the measurement structure and cannot be edited. */
  editable: boolean;
  required: boolean;
  width?: number;
  /** Value proposed for a row that has never been saved (template value of the form). */
  defaultValue?: number | string | null;
}

/** A row of the raw-reading table. */
export interface TestRowDefinition {
  rowKey: string;
  sequence: number;
  label: LocalizedText;
  /** Optional grouping of rows, e.g. one group per setpoint. */
  group?: { key: string; label: LocalizedText };
  /** Values fixed by the measurement structure (set flow, set temperature, …). */
  fixed: Record<string, number | string>;
  /** Localized display text for fixed string values; the stored value stays a stable code. */
  display?: Record<string, LocalizedText>;
}

/** A read-only column or summary value calculated from the raw readings. */
export interface TestCalculatedLabel {
  key: string;
  label: LocalizedText;
  unit?: string;
}

export interface TestInputDefinition {
  tableTitle: LocalizedText;
  fields: readonly TestInputField[];
  columns: readonly TestColumn[];
  rows: readonly TestRowDefinition[];
  /** Calculated columns shown next to the raw inputs while data are entered. */
  calculatedColumns: readonly TestCalculatedLabel[];
  /** Calculated summary values shown per row group under the table. */
  summaries: readonly TestCalculatedLabel[];
}

export type ReadingValues = Record<string, RawReadingValue>;

export interface TestReading {
  rowKey: string;
  values: ReadingValues;
}

/** Raw data of one test exactly as entered. */
export interface TestData {
  inputs: Record<string, unknown>;
  readings: TestReading[];
}

export type IssueSeverity = 'ERROR' | 'WARNING';

/** A problem found in the entered data. Errors block the calculation of the test. */
export interface EngineIssue {
  severity: IssueSeverity;
  /** Stable machine code, e.g. `MISSING_VALUE`. */
  code: string;
  message: LocalizedText;
  rowKey: string | null;
  fieldKey: string | null;
}

/** A value produced by a test module. */
export interface CalculatedParameter {
  parameterKey: string;
  label: LocalizedText;
  category: ResultCategory;
  value: number | null;
  /**
   * Exact decimal value behind `value`. The comparison with an acceptance limit is
   * made on this value, so the decision never depends on a double conversion.
   * It is not persisted: the stored result keeps the numeric value.
   */
  exact: Decimal | null;
  unit: string;
  /** Human-readable formula, e.g. `Qactual = V / t`. */
  formula: string;
  /** Reading or setpoint the value belongs to; `null` for test-level values. */
  scopeKey: string | null;
  scopeLabel: LocalizedText | null;
  /** Nominal value used by the `PERCENTAGE_DEVIATION` evaluation mode. */
  nominal: number | null;
}

export type GraphPoint = { x: number | string; y: number };

export type GraphTone = 'data' | 'reference' | 'limit' | 'mean';

export interface GraphSeries {
  key: string;
  name: LocalizedText;
  type: 'line' | 'scatter' | 'bar';
  points: GraphPoint[];
  /** Draw a marker at every point (line series). */
  markers?: boolean;
  dashed?: boolean;
  tone?: GraphTone;
}

/** A constant reference line, e.g. the set flow or an acceptance limit. */
export interface GraphReferenceLine {
  axis: 'x' | 'y';
  value: number;
  label: LocalizedText;
  style: 'solid' | 'dashed';
  tone: GraphTone;
}

/** A shaded region, e.g. the acceptance range or a warning region. */
export interface GraphBand {
  axis: 'x' | 'y';
  from: number;
  to: number;
  label: LocalizedText;
  tone: 'acceptance' | 'warning';
}

export interface GraphAnnotation {
  x: number | string;
  y: number;
  label: LocalizedText;
}

/**
 * Serializable description of a graph.
 *
 * The specification is built from entered measurements only and is stored with the
 * calibration graph. The interface turns it into a chart; the engine never depends on
 * a charting library.
 */
export interface GraphSpec {
  title: LocalizedText;
  xAxis: { label: LocalizedText; unit: string };
  yAxis: { label: LocalizedText; unit: string };
  series: GraphSeries[];
  referenceLines: GraphReferenceLine[];
  bands: GraphBand[];
  annotations: GraphAnnotation[];
  /** Text shown under the chart: equation, statistics and acceptance information. */
  notes: LocalizedText[];
}

export interface TestGraph {
  graphKey: string;
  spec: GraphSpec;
}

/** Everything a test module produces from valid data. */
export interface TestCalculation {
  parameters: CalculatedParameter[];
  graphs: TestGraph[];
  warnings: EngineIssue[];
}

/** Values shown next to the raw inputs while the operator is entering data. */
export interface TestPreview {
  /** Calculated cells of the table, by row key and calculated-column key. */
  rows: Record<string, Record<string, string>>;
  /** Calculated summary values, by group key (or `default`) and summary key. */
  groups: Record<string, Record<string, string>>;
}

export interface TestModule {
  code: TestCode;
  /** Version of the formula set of this test. */
  formulaVersion: string;
  input: TestInputDefinition;
  /** Checks the entered data against the measurement structure and physical plausibility. */
  validate(data: TestData): EngineIssue[];
  /**
   * Calculates every value, statistic and graph. Called only with data that passed
   * `validate`; a calculation problem that validation cannot foresee is reported by
   * throwing `EngineDataError`.
   */
  calculate(data: TestData, criteria: readonly AcceptanceCriterion[]): TestCalculation;
  /** Live display of the formulas while data are being entered. */
  preview(data: TestData, criteria: readonly AcceptanceCriterion[]): TestPreview;
}
