import { describe, expect, it } from 'vitest';
import { dec } from './decimal';
import { EngineDataError } from './issues';
import { linearRegression, maxAbsolute, summarize } from './statistics';

describe('summarize', () => {
  it('calculates the mean, the sample standard deviation and %RSD', () => {
    const statistics = summarize([2, 4, 4, 4, 5, 5, 7, 9].map(dec));
    expect(statistics.n).toBe(8);
    expect(statistics.mean.toString()).toBe('5');
    // Sample variance = 32 / 7 (denominator n − 1).
    expect(statistics.standardDeviation.toNumber()).toBeCloseTo(Math.sqrt(32 / 7), 12);
    expect(statistics.rsdPercent?.toNumber()).toBeCloseTo((Math.sqrt(32 / 7) / 5) * 100, 10);
    expect(statistics.min.toString()).toBe('2');
    expect(statistics.max.toString()).toBe('9');
  });

  it('uses n − 1, not n, in the standard deviation', () => {
    const statistics = summarize([1, 3].map(dec));
    expect(statistics.mean.toString()).toBe('2');
    expect(statistics.standardDeviation.toString()).toBe('1.414213562373095048801688724209698');
  });

  it('refuses to calculate a sample standard deviation from fewer than two values', () => {
    expect(() => summarize([dec(5)])).toThrow(EngineDataError);
  });

  it('reports %RSD as undefined when the mean is zero', () => {
    const statistics = summarize([dec(-1), dec(1)]);
    expect(statistics.mean.isZero()).toBe(true);
    expect(statistics.rsdPercent).toBeNull();
  });

  it('keeps decimal values exact', () => {
    const statistics = summarize([dec('0.1'), dec('0.2'), dec('0.3')]);
    expect(statistics.mean.toString()).toBe('0.2');
  });
});

describe('maxAbsolute', () => {
  it('returns the largest magnitude', () => {
    expect(maxAbsolute([dec(-3.5), dec(1.2), dec(2)]).toString()).toBe('3.5');
  });
});

describe('linearRegression', () => {
  it('recovers slope, intercept, r and R² of a perfect line', () => {
    const result = linearRegression([
      { x: dec(1), y: dec(3) },
      { x: dec(2), y: dec(5) },
      { x: dec(3), y: dec(7) },
      { x: dec(4), y: dec(9) },
    ]);
    expect(result.slope.toString()).toBe('2');
    expect(result.intercept.toString()).toBe('1');
    expect(result.pearsonR.toString()).toBe('1');
    expect(result.rSquared.toString()).toBe('1');
    expect(result.residuals.every((residual) => residual.residual.isZero())).toBe(true);
  });

  it('calculates Pearson r and R² as two separate quantities', () => {
    const result = linearRegression(
      [1, 2, 3, 4, 5].map((x, index) => ({ x: dec(x), y: dec([2, 4, 5, 4, 5][index] as number) })),
    );
    expect(result.slope.toString()).toBe('0.6');
    expect(result.intercept.toString()).toBe('2.2');
    expect(result.pearsonR.toNumber()).toBeCloseTo(6 / Math.sqrt(60), 12);
    expect(result.rSquared.toNumber()).toBeCloseTo(0.6, 12);
    expect(result.rSquared.toNumber()).not.toBe(result.pearsonR.toNumber());
  });

  it('returns a negative correlation for a decreasing relationship', () => {
    const result = linearRegression([
      { x: dec(1), y: dec(5) },
      { x: dec(2), y: dec(3) },
      { x: dec(3), y: dec(1) },
    ]);
    expect(result.pearsonR.toString()).toBe('-1');
    expect(result.slope.toString()).toBe('-2');
  });

  it('keeps r within −1 and 1 for a perfect fit', () => {
    const result = linearRegression([
      { x: dec(0.1), y: dec(0.3) },
      { x: dec(0.2), y: dec(0.6) },
      { x: dec(0.7), y: dec(2.1) },
    ]);
    expect(result.pearsonR.lte(1)).toBe(true);
    expect(result.pearsonR.gte(-1)).toBe(true);
  });

  it('rejects data in which the independent values do not vary', () => {
    try {
      linearRegression([
        { x: dec(5), y: dec(1) },
        { x: dec(5), y: dec(2) },
      ]);
      throw new Error('expected a rejection');
    } catch (cause) {
      expect(cause).toBeInstanceOf(EngineDataError);
      expect((cause as EngineDataError).issues[0]?.code).toBe('ZERO_VARIANCE_X');
    }
  });

  it('rejects data in which the responses do not vary', () => {
    try {
      linearRegression([
        { x: dec(1), y: dec(4) },
        { x: dec(2), y: dec(4) },
      ]);
      throw new Error('expected a rejection');
    } catch (cause) {
      expect(cause).toBeInstanceOf(EngineDataError);
      expect((cause as EngineDataError).issues[0]?.code).toBe('ZERO_VARIANCE_Y');
    }
  });

  it('returns residuals that sum to zero', () => {
    const result = linearRegression([
      { x: dec(10), y: dec(10500) },
      { x: dec(20), y: dec(20400) },
      { x: dec(30), y: dec(30600) },
      { x: dec(40), y: dec(40300) },
      { x: dec(50), y: dec(50800) },
    ]);
    const total = result.residuals.reduce((sum, residual) => sum.plus(residual.residual), dec(0));
    expect(total.abs().toNumber()).toBeLessThan(1e-20);
  });
});
