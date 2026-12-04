import { Decimal, HUNDRED, ZERO } from './decimal';
import { EngineDataError, error } from './issues';
import { localized } from '@/domain/shared/localized';

/**
 * Descriptive statistics and linear regression on decimal values.
 *
 * Definitions follow the authoritative reference: the sample standard deviation uses
 * `n − 1` in the denominator and %RSD is `SD / mean × 100`. Pearson's `r` and the
 * coefficient of determination `R²` are always reported as two separate quantities.
 */

export interface SummaryStatistics {
  n: number;
  mean: Decimal;
  /** Sample standard deviation (denominator `n − 1`). */
  standardDeviation: Decimal;
  /** `SD / mean × 100`; `null` when the mean is zero. */
  rsdPercent: Decimal | null;
  min: Decimal;
  max: Decimal;
}

export function mean(values: readonly Decimal[]): Decimal {
  if (values.length === 0) {
    throw new EngineDataError([
      error('NO_VALUES', localized('No values to average.', 'لا توجد قيم لحساب المتوسط.')),
    ]);
  }
  return values.reduce((sum, value) => sum.plus(value), ZERO).div(values.length);
}

/** Mean, sample standard deviation, %RSD, minimum and maximum of at least two values. */
export function summarize(values: readonly Decimal[]): SummaryStatistics {
  if (values.length < 2) {
    throw new EngineDataError([
      error(
        'INSUFFICIENT_READINGS',
        localized(
          'At least two readings are required to calculate the sample standard deviation.',
          'يلزم وجود قراءتين على الأقل لحساب الانحراف المعياري للعينة.',
        ),
      ),
    ]);
  }
  const average = mean(values);
  const sumOfSquares = values.reduce((sum, value) => sum.plus(value.minus(average).pow(2)), ZERO);
  const standardDeviation = sumOfSquares.div(values.length - 1).sqrt();
  return {
    n: values.length,
    mean: average,
    standardDeviation,
    rsdPercent: average.isZero() ? null : standardDeviation.div(average).times(HUNDRED),
    min: values.reduce((lowest, value) => (value.lt(lowest) ? value : lowest)),
    max: values.reduce((highest, value) => (value.gt(highest) ? value : highest)),
  };
}

/** Largest absolute value of a non-empty list. */
export function maxAbsolute(values: readonly Decimal[]): Decimal {
  if (values.length === 0) {
    throw new EngineDataError([
      error('NO_VALUES', localized('No values to compare.', 'لا توجد قيم للمقارنة.')),
    ]);
  }
  return values.reduce((largest, value) => {
    const magnitude = value.abs();
    return magnitude.gt(largest) ? magnitude : largest;
  }, ZERO);
}

export interface RegressionPoint {
  x: Decimal;
  y: Decimal;
}

export interface RegressionResidual extends RegressionPoint {
  predicted: Decimal;
  /** `y − predicted`. */
  residual: Decimal;
}

export interface RegressionResult {
  n: number;
  /** `y = slope · x + intercept`. */
  slope: Decimal;
  intercept: Decimal;
  /** Pearson correlation coefficient, between −1 and 1. */
  pearsonR: Decimal;
  /** Coefficient of determination, `r²`. Reported separately from `r`. */
  rSquared: Decimal;
  meanX: Decimal;
  meanY: Decimal;
  residuals: RegressionResidual[];
}

/**
 * Ordinary least-squares regression of `y` on `x` with Pearson's `r`, `R²` and the
 * residuals of every point. A data set in which `x` or `y` does not vary has no
 * defined correlation coefficient and is rejected instead of being reported as zero.
 */
export function linearRegression(points: readonly RegressionPoint[]): RegressionResult {
  if (points.length < 2) {
    throw new EngineDataError([
      error(
        'INSUFFICIENT_READINGS',
        localized(
          'At least two points are required for a linear regression.',
          'يلزم وجود نقطتين على الأقل لإجراء انحدار خطي.',
        ),
      ),
    ]);
  }
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const meanX = mean(xs);
  const meanY = mean(ys);

  let sxx = ZERO;
  let syy = ZERO;
  let sxy = ZERO;
  for (const point of points) {
    const dx = point.x.minus(meanX);
    const dy = point.y.minus(meanY);
    sxx = sxx.plus(dx.times(dx));
    syy = syy.plus(dy.times(dy));
    sxy = sxy.plus(dx.times(dy));
  }

  if (sxx.isZero()) {
    throw new EngineDataError([
      error(
        'ZERO_VARIANCE_X',
        localized(
          'The independent values do not vary, so the regression slope and the correlation coefficient are undefined.',
          'القيم المستقلة غير متغيرة، لذلك يكون ميل الانحدار ومعامل الارتباط غير معرّفين.',
        ),
      ),
    ]);
  }
  if (syy.isZero()) {
    throw new EngineDataError([
      error(
        'ZERO_VARIANCE_Y',
        localized(
          'The measured responses do not vary, so the correlation coefficient is undefined.',
          'الاستجابات المقاسة غير متغيرة، لذلك يكون معامل الارتباط غير معرّف.',
        ),
      ),
    ]);
  }

  const slope = sxy.div(sxx);
  const intercept = meanY.minus(slope.times(meanX));
  // Rounding at the 34th digit can push a perfect correlation a hair past ±1.
  const pearsonR = Decimal.max(
    Decimal.min(sxy.div(sxx.times(syy).sqrt()), new Decimal(1)),
    new Decimal(-1),
  );

  return {
    n: points.length,
    slope,
    intercept,
    pearsonR,
    rSquared: pearsonR.pow(2),
    meanX,
    meanY,
    residuals: points.map((point) => {
      const predicted = slope.times(point.x).plus(intercept);
      return { ...point, predicted, residual: point.y.minus(predicted) };
    }),
  };
}
