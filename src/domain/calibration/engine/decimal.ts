import Decimal from 'decimal.js';
import type { RawReadingValue } from '../types';

/**
 * Decimal arithmetic for the calibration engine.
 *
 * Every calculation runs on decimal.js values, so intermediate results are not
 * affected by binary floating-point representation. Raw readings are converted
 * without rounding: a JavaScript number becomes the decimal value of its shortest
 * round-trip representation (`10.05`, not `10.049999999999999`), and a numeric
 * string is parsed exactly.
 */

/** 34 significant digits: more than double precision, enough for every formula used. */
Decimal.set({ precision: 34, rounding: Decimal.ROUND_HALF_UP });

export { Decimal };
export type DecimalInput = Decimal | number | string;

export function dec(value: DecimalInput): Decimal {
  return value instanceof Decimal ? value : new Decimal(value);
}

/** Strict decimal notation: an optional sign, digits and an optional fraction. */
const DECIMAL_TEXT = /^[+-]?(\d+\.?\d*|\.\d+)$/;

/**
 * Decimal value of a raw reading, or `null` when the reading is missing or is not a
 * finite number. A missing value is never replaced by zero.
 */
export function decimalFromRaw(value: RawReadingValue | undefined): Decimal | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? new Decimal(value) : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return DECIMAL_TEXT.test(trimmed) ? new Decimal(trimmed) : null;
  }
  return null;
}

/**
 * JavaScript number of a decimal value. Used only when a result is persisted or
 * displayed; the comparison against an acceptance limit is always made on the
 * decimal value before this conversion.
 */
export function toNumber(value: Decimal): number {
  return value.toNumber();
}

/** Display text of a decimal value; the stored value itself is never rounded. */
export function formatDecimal(value: Decimal | null, fractionDigits = 6): string {
  if (value === null) return '—';
  return value.toDecimalPlaces(fractionDigits).toString();
}

export const ZERO = new Decimal(0);
export const HUNDRED = new Decimal(100);
