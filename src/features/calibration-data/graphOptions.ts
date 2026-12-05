import type { EChartsCoreOption } from 'echarts/core';
import type { Language } from '@/core/config/app';
import type { GraphSeries, GraphSpec, GraphTone } from '@/domain/calibration/engine/types';
import { pickText } from '@/domain/shared/localized';

/**
 * Turns a stored graph specification into an ECharts option.
 *
 * The specification contains entered measurements only; nothing is generated here.
 */

const DATA_COLORS = ['#2f6f6b', '#c9a227', '#24587a', '#8a5a00', '#6b4f9b', '#a0522d'];

const TONE_COLORS: Record<Exclude<GraphTone, 'data'>, { light: string; dark: string }> = {
  reference: { light: '#5a667d', dark: '#aab4c8' },
  limit: { light: '#b3261e', dark: '#ff9c94' },
  mean: { light: '#24587a', dark: '#8fc7ea' },
};

const BAND_COLORS = {
  acceptance: { light: 'rgba(31, 111, 61, 0.10)', dark: 'rgba(127, 209, 155, 0.14)' },
  warning: { light: 'rgba(138, 90, 0, 0.12)', dark: 'rgba(242, 192, 99, 0.16)' },
};

function axisName(label: string, unit: string): string {
  return unit ? `${label} (${unit})` : label;
}

/**
 * Explicit range for an axis whose values are all (numerically) equal, for example a
 * residual plot whose residuals are all zero. Such an axis has no usable extent and
 * the charting library refuses to draw it; a symmetric range around the value is
 * used instead. This is a display range only: the plotted values are not changed.
 * `null` is returned for an axis with a normal spread, which keeps the automatic
 * scaling of the charting library.
 */
function flatAxisRange(spec: GraphSpec, axis: 'x' | 'y'): { min: number; max: number } | null {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  let categorical = false;
  const add = (value: number | string): void => {
    if (typeof value !== 'number') {
      // A categorical axis is scaled by the charting library itself.
      categorical = true;
      return;
    }
    if (!Number.isFinite(value)) return;
    if (value < min) min = value;
    if (value > max) max = value;
  };
  for (const series of spec.series) {
    for (const point of series.points) add(point[axis]);
  }
  for (const line of spec.referenceLines) {
    if (line.axis === axis) add(line.value);
  }
  for (const band of spec.bands) {
    if (band.axis === axis) {
      add(band.from);
      add(band.to);
    }
  }
  for (const annotation of spec.annotations) add(annotation[axis]);

  if (categorical || !Number.isFinite(min) || !Number.isFinite(max)) return null;
  const magnitude = Math.max(Math.abs(min), Math.abs(max));
  if (max - min > 1e-12 * Math.max(1, magnitude)) return null;
  const centre = (min + max) / 2;
  const padding = Math.max(Math.abs(centre) * 0.1, 1);
  return { min: centre - padding, max: centre + padding };
}

function seriesColor(series: GraphSeries, dataIndex: number, dark: boolean): string {
  if (series.tone && series.tone !== 'data') {
    return TONE_COLORS[series.tone][dark ? 'dark' : 'light'];
  }
  return DATA_COLORS[dataIndex % DATA_COLORS.length] as string;
}

export function toEChartsOption(
  spec: GraphSpec,
  lang: Language,
  dark: boolean,
  compact = false,
): EChartsCoreOption {
  const textColor = dark ? '#e6ebf5' : '#131c2e';
  const mutedColor = dark ? '#aab4c8' : '#5a667d';
  const gridLine = dark ? '#26324d' : '#dfe4ec';

  let dataIndex = 0;
  // The series are assembled as plain option objects: the first series carries the
  // reference lines and bands of the whole chart.
  const series: Record<string, unknown>[] = spec.series.map((item) => {
    const color = seriesColor(item, item.tone === 'data' || !item.tone ? dataIndex++ : 0, dark);
    const data = item.points.map((point) => [point.x, point.y]);
    const base = {
      name: pickText(item.name, lang),
      data,
      itemStyle: { color },
      emphasis: { focus: 'series' as const },
    };
    if (item.type === 'bar') {
      return { ...base, type: 'bar' as const, barMaxWidth: 36 };
    }
    if (item.type === 'scatter') {
      return { ...base, type: 'scatter' as const, symbolSize: 10 };
    }
    return {
      ...base,
      type: 'line' as const,
      symbol: item.markers ? 'circle' : 'none',
      symbolSize: 8,
      lineStyle: { color, width: 2, type: item.dashed ? ('dashed' as const) : ('solid' as const) },
    };
  });

  const first = series[0];
  if (first) {
    const markLine = spec.referenceLines.map((line) => ({
      [line.axis === 'x' ? 'xAxis' : 'yAxis']: line.value,
      lineStyle: {
        type: line.style,
        color: TONE_COLORS[line.tone === 'data' ? 'reference' : line.tone][dark ? 'dark' : 'light'],
        width: 2,
      },
      label: {
        formatter: pickText(line.label, lang),
        color: textColor,
        position: 'insideEndTop',
      },
    }));
    const markArea = spec.bands.map((band) => [
      {
        [band.axis === 'x' ? 'xAxis' : 'yAxis']: band.from,
        itemStyle: { color: BAND_COLORS[band.tone][dark ? 'dark' : 'light'] },
        label: {
          show: true,
          formatter: pickText(band.label, lang),
          color: mutedColor,
          position: 'insideTop',
        },
      },
      { [band.axis === 'x' ? 'xAxis' : 'yAxis']: band.to },
    ]);
    if (markLine.length > 0) first.markLine = { silent: true, symbol: 'none', data: markLine };
    if (markArea.length > 0) first.markArea = { silent: true, data: markArea };
  }

  for (const annotation of spec.annotations) {
    series.push({
      name: '',
      type: 'scatter',
      symbolSize: 12,
      data: [
        {
          value: [annotation.x, annotation.y],
          label: {
            show: true,
            formatter: pickText(annotation.label, lang),
            color: textColor,
            position: 'top',
            fontWeight: 600,
          },
        },
      ],
      itemStyle: { color: TONE_COLORS.mean[dark ? 'dark' : 'light'] },
      tooltip: { show: false },
    });
  }

  const xRange = flatAxisRange(spec, 'x');
  const yRange = flatAxisRange(spec, 'y');

  return {
    animation: false,
    grid: { left: 12, right: 24, top: compact ? 12 : 36, bottom: 12, containLabel: true },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'cross' },
      confine: true,
    },
    legend: {
      show: !compact && spec.series.length > 1,
      top: 0,
      textStyle: { color: mutedColor },
    },
    xAxis: {
      type: 'value',
      ...xRange,
      name: compact ? '' : axisName(pickText(spec.xAxis.label, lang), spec.xAxis.unit),
      nameLocation: 'middle',
      nameGap: 30,
      nameTextStyle: { color: mutedColor },
      axisLabel: { color: mutedColor },
      axisLine: { lineStyle: { color: gridLine } },
      splitLine: { lineStyle: { color: gridLine, type: 'dashed' } },
    },
    yAxis: {
      type: 'value',
      ...yRange,
      name: compact ? '' : axisName(pickText(spec.yAxis.label, lang), spec.yAxis.unit),
      nameLocation: 'middle',
      nameGap: 48,
      nameTextStyle: { color: mutedColor },
      axisLabel: { color: mutedColor },
      axisLine: { lineStyle: { color: gridLine } },
      splitLine: { lineStyle: { color: gridLine, type: 'dashed' } },
    },
    series,
  };
}
