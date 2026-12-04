import type { LocalizedText } from '@/domain/shared/types';
import type { GraphSpec } from './types';

/**
 * Structural check of a stored graph specification.
 *
 * Graph specifications are stored as plain JSON. Before they are drawn, they are
 * checked against the engine type, so a damaged or foreign record can never be
 * rendered as a chart. Nothing is repaired or generated here.
 */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isText(value: unknown): value is LocalizedText {
  return isRecord(value) && typeof value.en === 'string';
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isAxis(value: unknown): boolean {
  return isRecord(value) && isText(value.label) && typeof value.unit === 'string';
}

function isSeries(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (typeof value.key !== 'string' || !isText(value.name)) return false;
  if (!['line', 'scatter', 'bar'].includes(String(value.type))) return false;
  if (!Array.isArray(value.points)) return false;
  return value.points.every(
    (point) =>
      isRecord(point) && (isNumber(point.x) || typeof point.x === 'string') && isNumber(point.y),
  );
}

function isReferenceLine(value: unknown): boolean {
  return (
    isRecord(value) &&
    (value.axis === 'x' || value.axis === 'y') &&
    isNumber(value.value) &&
    isText(value.label) &&
    (value.style === 'solid' || value.style === 'dashed')
  );
}

function isBand(value: unknown): boolean {
  return (
    isRecord(value) &&
    (value.axis === 'x' || value.axis === 'y') &&
    isNumber(value.from) &&
    isNumber(value.to) &&
    isText(value.label)
  );
}

function isAnnotation(value: unknown): boolean {
  return (
    isRecord(value) &&
    (isNumber(value.x) || typeof value.x === 'string') &&
    isNumber(value.y) &&
    isText(value.label)
  );
}

/** Returns the specification when it matches the engine type, otherwise `null`. */
export function parseGraphSpec(value: unknown): GraphSpec | null {
  if (!isRecord(value)) return null;
  if (!isText(value.title) || !isAxis(value.xAxis) || !isAxis(value.yAxis)) return null;
  if (!Array.isArray(value.series) || !value.series.every(isSeries)) return null;
  if (!Array.isArray(value.referenceLines) || !value.referenceLines.every(isReferenceLine)) {
    return null;
  }
  if (!Array.isArray(value.bands) || !value.bands.every(isBand)) return null;
  if (!Array.isArray(value.annotations) || !value.annotations.every(isAnnotation)) return null;
  if (!Array.isArray(value.notes) || !value.notes.every(isText)) return null;
  return value as unknown as GraphSpec;
}
