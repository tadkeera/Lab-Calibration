import { describe, expect, it } from 'vitest';
import type { GraphSpec } from '@/domain/calibration/engine/types';
import { toEChartsOption } from './graphOptions';

/**
 * Chart options built from a stored graph specification.
 *
 * The tests check the axis range of a flat series (for example residuals that are
 * all zero): the charting library refuses to draw an axis without spread, so the
 * option gives it a symmetric range. The plotted values are never changed.
 */

const text = { en: 'x', ar: 'x' };

function residualSpec(ys: number[]): GraphSpec {
  return {
    title: text,
    xAxis: { label: text, unit: 'µL' },
    yAxis: { label: text, unit: 'AU' },
    series: [
      {
        key: 'residuals',
        name: text,
        type: 'scatter',
        points: ys.map((y, index) => ({ x: (index + 1) * 10, y })),
        tone: 'data',
      },
    ],
    referenceLines: [{ axis: 'y', value: 0, label: text, style: 'solid', tone: 'reference' }],
    bands: [],
    annotations: [],
    notes: [],
  };
}

function axisRange(option: ReturnType<typeof toEChartsOption>, axis: 'xAxis' | 'yAxis') {
  const config = option[axis] as { min?: number; max?: number } | undefined;
  return { min: config?.min, max: config?.max };
}

describe('toEChartsOption', () => {
  it('gives a symmetric range to an axis whose values are all zero', () => {
    const option = toEChartsOption(residualSpec([0, 0, 0, 0]), 'en', false);
    expect(axisRange(option, 'yAxis')).toEqual({ min: -1, max: 1 });
    // The x axis has a normal spread and keeps the automatic scaling.
    expect(axisRange(option, 'xAxis')).toEqual({ min: undefined, max: undefined });
  });

  it('treats values that differ only by floating-point noise as flat', () => {
    const option = toEChartsOption(residualSpec([-1e-29, -9e-30, 0, 0]), 'en', false);
    expect(axisRange(option, 'yAxis')).toEqual({ min: -1, max: 1 });
  });

  it('keeps a range around a constant value that is not zero', () => {
    const option = toEChartsOption(
      { ...residualSpec([5, 5, 5]), referenceLines: [] },
      'en',
      false,
    );
    expect(axisRange(option, 'yAxis')).toEqual({ min: 4, max: 6 });
  });

  it('leaves a normal series to the automatic scaling', () => {
    const option = toEChartsOption(residualSpec([80, -70, 80, -270, 180]), 'en', false);
    expect(axisRange(option, 'yAxis')).toEqual({ min: undefined, max: undefined });
  });

  it('plots the stored points unchanged', () => {
    const spec = residualSpec([80, -70, 80]);
    const option = toEChartsOption(spec, 'en', false);
    const series = option.series as { data: number[][] }[];
    expect(series[0]?.data).toEqual([
      [10, 80],
      [20, -70],
      [30, 80],
    ]);
  });
});
