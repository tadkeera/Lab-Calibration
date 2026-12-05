import { useEffect, useRef, useState } from 'react';
import type { Language } from '@/core/config/app';
import { parseGraphSpec } from '@/domain/calibration/engine/graphSpec';
import { echarts } from '@/features/calibration-data/echartsSetup';
import { toEChartsOption } from '@/features/calibration-data/graphOptions';

/**
 * Images of the stored calibration graphs, for use inside a document page.
 *
 * Each graph is drawn off-screen from its stored specification with the same option
 * builder as the on-screen chart, at a pixel ratio chosen for print. A graph that
 * cannot be drawn is reported as `null`; the document then shows its title instead
 * of a picture. No value is ever generated to replace a missing graph.
 */

export interface GraphImageSource {
  id: string;
  spec: unknown;
}

export interface GraphImageOptions {
  lang: Language;
  width: number;
  height: number;
  pixelRatio: number;
}

function canvasSupported(): boolean {
  if (typeof document === 'undefined') return false;
  // A test runner has no drawing surface; asking for one only produces noise.
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return false;
  try {
    const probe = document.createElement('canvas');
    return typeof probe.getContext === 'function' && probe.getContext('2d') !== null;
  } catch {
    return false;
  }
}

const nextFrame = (): Promise<void> =>
  new Promise((resolve) => {
    window.setTimeout(resolve, 0);
  });

/** Renders every graph; resolves with one entry per graph id. */
export async function renderGraphImages(
  graphs: readonly GraphImageSource[],
  options: GraphImageOptions,
  isCancelled: () => boolean = () => false,
): Promise<Map<string, string | null>> {
  const images = new Map<string, string | null>();
  if (!canvasSupported()) {
    for (const graph of graphs) images.set(graph.id, null);
    return images;
  }
  for (const graph of graphs) {
    if (isCancelled()) return images;
    const spec = parseGraphSpec(graph.spec);
    if (!spec) {
      images.set(graph.id, null);
      continue;
    }
    const container = document.createElement('div');
    container.style.position = 'absolute';
    container.style.left = '-10000px';
    container.style.top = '0';
    container.style.width = `${options.width}px`;
    container.style.height = `${options.height}px`;
    document.body.appendChild(container);
    try {
      const chart = echarts.init(container, undefined, {
        renderer: 'canvas',
        width: options.width,
        height: options.height,
        devicePixelRatio: options.pixelRatio,
      });
      chart.setOption(
        {
          ...toEChartsOption(spec, options.lang, false, false),
          backgroundColor: '#ffffff',
          tooltip: { show: false },
        },
        true,
      );
      images.set(
        graph.id,
        chart.getDataURL({
          type: 'png',
          pixelRatio: options.pixelRatio,
          backgroundColor: '#ffffff',
        }),
      );
      chart.dispose();
    } catch {
      images.set(graph.id, null);
    } finally {
      container.remove();
    }
    // Yield between graphs so the interface stays responsive while a document is prepared.
    await nextFrame();
  }
  return images;
}

/** React hook around `renderGraphImages`; re-renders when the set of graphs or the language changes. */
export function useGraphImages(
  graphs: readonly GraphImageSource[],
  options: GraphImageOptions,
): ReadonlyMap<string, string | null> {
  const [images, setImages] = useState<Map<string, string | null>>(() => new Map());
  const graphsRef = useRef(graphs);
  graphsRef.current = graphs;
  const signature = graphs.map((graph) => graph.id).join('|');
  const { lang, width, height, pixelRatio } = options;

  useEffect(() => {
    let cancelled = false;
    void renderGraphImages(
      graphsRef.current,
      { lang, width, height, pixelRatio },
      () => cancelled,
    ).then((result) => {
      if (!cancelled) setImages(result);
    });
    return () => {
      cancelled = true;
    };
  }, [signature, lang, width, height, pixelRatio]);

  return images;
}
