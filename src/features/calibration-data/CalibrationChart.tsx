import { useEffect, useRef, useState } from 'react';
import { Alert } from 'antd';
import { BarChart, LineChart, ScatterChart } from 'echarts/charts';
import {
  GridComponent,
  LegendComponent,
  MarkAreaComponent,
  MarkLineComponent,
  TooltipComponent,
} from 'echarts/components';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { useTranslation } from 'react-i18next';
import { useAppPreferences } from '@/app/providers/AppPreferencesProvider';
import { useLanguage } from '@/core/i18n/useLanguage';
import type { GraphSpec } from '@/domain/calibration/engine/types';
import { pickText } from '@/domain/shared/localized';
import { toEChartsOption } from './graphOptions';

echarts.use([
  LineChart,
  ScatterChart,
  BarChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  MarkLineComponent,
  MarkAreaComponent,
  CanvasRenderer,
]);

export interface CalibrationChartProps {
  spec: GraphSpec;
  height?: number;
  /** Compact mode for previews: no notes, smaller height. */
  preview?: boolean;
}

/**
 * Renders a stored graph specification.
 *
 * The chart is drawn from the measurements in the specification. When the browser
 * environment cannot provide a drawing surface (for example a test runner), a notice
 * is shown instead of an empty box; the data are never replaced by sample values.
 */
/** Whether the environment can provide a 2D drawing surface. */
function canvasSupported(): boolean {
  try {
    const probe = document.createElement('canvas');
    return typeof probe.getContext === 'function' && probe.getContext('2d') !== null;
  } catch {
    return false;
  }
}

export function CalibrationChart({ spec, height = 340, preview = false }: CalibrationChartProps) {
  const { t } = useTranslation();
  const lang = useLanguage();
  const { resolvedTheme } = useAppPreferences();
  const container = useRef<HTMLDivElement>(null);
  const chart = useRef<echarts.ECharts | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const element = container.current;
    if (!element) return undefined;
    if (!canvasSupported()) {
      setFailed(true);
      return undefined;
    }
    let instance: echarts.ECharts | null = null;
    try {
      instance = echarts.init(element);
      chart.current = instance;
      setFailed(false);
    } catch {
      setFailed(true);
      return undefined;
    }
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => instance?.resize());
    observer?.observe(element);
    return () => {
      observer?.disconnect();
      try {
        instance?.dispose();
      } catch {
        // The drawing surface may already be gone when the page is closed.
      }
      chart.current = null;
    };
  }, []);

  useEffect(() => {
    if (!chart.current) return;
    try {
      chart.current.setOption(toEChartsOption(spec, lang, resolvedTheme === 'dark', preview), true);
    } catch {
      setFailed(true);
    }
  }, [spec, lang, resolvedTheme, preview]);

  if (failed) {
    return (
      <Alert
        type="info"
        showIcon
        message={t('results.chartUnavailable')}
        description={pickText(spec.title, lang)}
      />
    );
  }

  return (
    <div
      ref={container}
      style={{ width: '100%', height }}
      role="img"
      aria-label={pickText(spec.title, lang)}
    />
  );
}
