import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { OfficialHeader } from '@/components/branding/OfficialHeader';
import { useLanguage } from '@/core/i18n/useLanguage';
import { cx } from '@/core/utils/cx';
import type { ReportBlock } from './blocks';
import { CONTENT_WIDTH_PX, MM_TO_PX, PAGE_GEOMETRY, availableHeight } from './layout';
import { paginate, type BlockMeasurement, type PlacedBlock, type ReportPage } from './pagination';
import type { DocumentMeta } from './reportDocument';
import './report.css';

/**
 * Renders the pages of a calibration document as A4 sheets.
 *
 * The sheet width is fixed so that the layout is identical on screen, on paper and
 * in the PDF. The container scales the sheets to the width available on the screen.
 * A hidden measuring layer provides the height of every block to the paginator.
 */

export interface ReportPageViewProps {
  blocks: ReportBlock[];
  meta: DocumentMeta;
  /** Called whenever the number of pages changes. */
  onPagesChange?: (pageCount: number) => void;
  /** Called with the element that holds the sheets on screen. */
  onSheetsReady?: (element: HTMLDivElement | null) => void;
}

const PAGE_WIDTH_PX = PAGE_GEOMETRY.widthMm * MM_TO_PX;
const PAGE_HEIGHT_PX = PAGE_GEOMETRY.heightMm * MM_TO_PX;
const SHEET_GAP_PX = 20;

interface BlockProps {
  block: ReportBlock;
  rowFrom?: number;
  rowTo?: number;
  continued?: boolean;
  continuedLabel?: string;
}

function Block({ block, rowFrom = 0, rowTo, continued = false, continuedLabel }: BlockProps) {
  switch (block.type) {
    case 'letterhead':
      return <OfficialHeader variant="full" />;
    case 'title':
      return (
        <div className="rpt-title">
          <h1>{block.text}</h1>
          <p dir="ltr">{block.subtitle}</p>
        </div>
      );
    case 'heading':
      return <h2 className={`rpt-heading rpt-heading-${block.level}`}>{block.text}</h2>;
    case 'paragraph':
      return (
        <p
          className={cx(
            'rpt-paragraph',
            block.tone && block.tone !== 'normal' && `is-${block.tone}`,
          )}
        >
          {block.text}
        </p>
      );
    case 'decision':
      return (
        <div className={cx('rpt-decision', `is-${block.tone}`)}>
          <span className="rpt-decision-label">{block.label}</span>
          <strong className="rpt-decision-value">{block.value}</strong>
          {block.note ? <span className="rpt-decision-note">{block.note}</span> : null}
        </div>
      );
    case 'keyValues':
      return (
        <dl className="rpt-kv">
          {block.rows.map((row) => (
            <div className="rpt-kv-row" key={row.label}>
              <dt>{row.label}</dt>
              <dd dir={row.ltr ? 'ltr' : undefined}>{row.value}</dd>
            </div>
          ))}
        </dl>
      );
    case 'table': {
      const rows = rowTo === undefined ? block.rows : block.rows.slice(rowFrom, rowTo);
      const caption =
        block.caption && continued && continuedLabel
          ? `${block.caption} — ${continuedLabel}`
          : block.caption;
      return (
        <table className="rpt-table">
          {caption ? <caption>{caption}</caption> : null}
          <thead>
            <tr>
              {block.columns.map((column) => (
                <th
                  key={column.key}
                  style={column.width ? { width: column.width } : undefined}
                  className={column.align ? `is-${column.align}` : undefined}
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={rowFrom + index}>
                {block.columns.map((column) => (
                  <td
                    key={column.key}
                    dir={column.ltr ? 'ltr' : undefined}
                    className={column.align ? `is-${column.align}` : undefined}
                  >
                    {row[column.key] ?? ''}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    }
    case 'image':
      return (
        <figure className="rpt-figure" style={{ height: `${block.heightMm}mm` }}>
          {block.src ? (
            <img src={block.src} alt={block.alt} />
          ) : (
            <div className="rpt-figure-missing">{block.alt}</div>
          )}
          {block.caption || (block.notes && block.notes.length > 0) ? (
            <figcaption>
              {block.caption ? <strong>{block.caption}</strong> : null}
              {block.notes?.map((note) => (
                <span key={note}>{note}</span>
              ))}
            </figcaption>
          ) : null}
        </figure>
      );
    case 'signatures':
      return (
        <div className="rpt-signatures">
          {block.fields.map((field) => (
            <div className="rpt-signature" key={field.label}>
              <div className="rpt-signature-label">{field.label}</div>
              <div className="rpt-signature-line" />
              <div className="rpt-signature-name">{field.name}</div>
              <div className="rpt-signature-date" dir="ltr">
                {field.date}
              </div>
            </div>
          ))}
        </div>
      );
    case 'spacer':
      return <div style={{ height: `${block.heightMm}mm` }} />;
    case 'pageBreak':
      return null;
  }
}

export function ReportPageView({
  blocks,
  meta,
  onPagesChange,
  onSheetsReady,
}: ReportPageViewProps) {
  const { t } = useTranslation();
  const lang = useLanguage();
  const viewportRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const [pages, setPages] = useState<ReportPage[]>([]);
  const [scale, setScale] = useState(1);
  const pageCountRef = useRef(0);
  const callbacks = useRef({ onPagesChange, onSheetsReady });
  callbacks.current = { onPagesChange, onSheetsReady };

  // Scale the fixed-width sheets to the width available on screen.
  useEffect(() => {
    const element = viewportRef.current;
    if (!element) return undefined;
    const update = (): void => {
      const available = element.clientWidth;
      setScale(available > 0 ? Math.min(1, available / CONTENT_WIDTH_PX) : 1);
    };
    update();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // The document owns the print layout while it is mounted.
  useEffect(() => {
    document.body.classList.add('sbdma-report-print');
    return () => document.body.classList.remove('sbdma-report-print');
  }, []);

  useEffect(() => {
    callbacks.current.onSheetsReady?.(viewportRef.current);
    return () => callbacks.current.onSheetsReady?.(null);
  }, []);

  useEffect(() => {
    const root = measureRef.current;
    if (!root) return undefined;
    const measure = (): void => {
      const measurements = new Map<string, BlockMeasurement>();
      root.querySelectorAll<HTMLElement>('[data-block-id]').forEach((element) => {
        const id = element.dataset.blockId;
        if (!id) return;
        const rowHeights = Array.from(
          element.querySelectorAll<HTMLTableRowElement>('tbody tr'),
        ).map((row) => row.getBoundingClientRect().height);
        const bodyHeight = rowHeights.reduce((sum, value) => sum + value, 0);
        measurements.set(id, {
          height: element.getBoundingClientRect().height,
          ...(rowHeights.length > 0
            ? {
                rowHeights,
                overhead: element.getBoundingClientRect().height - bodyHeight,
              }
            : {}),
        });
      });
      const laidOut = paginate(blocks, measurements, availableHeight);
      // The placed blocks reference the current blocks, so the sheets always show
      // the latest content (for example a graph image that finished rendering).
      setPages(laidOut);
      if (laidOut.length !== pageCountRef.current) {
        pageCountRef.current = laidOut.length;
        callbacks.current.onPagesChange?.(laidOut.length);
      }
    };
    measure();
    const fonts = document.fonts as FontFaceSet | undefined;
    void fonts?.ready.then(() => measure());
    return undefined;
  }, [blocks, lang]);

  const continuedLabel = t('reports.document.continued');

  const sheets = useMemo(
    () => (
      <div
        className="rpt-sheets"
        style={{
          width: PAGE_WIDTH_PX,
          transform: scale === 1 ? undefined : `scale(${scale})`,
          transformOrigin: 'top left',
        }}
      >
        {pages.map((page) => (
          <section
            className="rpt-page"
            key={page.index}
            data-page={page.index + 1}
            style={{
              width: PAGE_WIDTH_PX,
              height: PAGE_HEIGHT_PX,
              paddingTop:
                (page.index === 0
                  ? PAGE_GEOMETRY.marginTopMm
                  : PAGE_GEOMETRY.marginTopMm + PAGE_GEOMETRY.runningHeaderMm) * MM_TO_PX,
              paddingBottom: (PAGE_GEOMETRY.marginBottomMm + PAGE_GEOMETRY.footerMm) * MM_TO_PX,
              paddingInline: PAGE_GEOMETRY.marginInlineMm * MM_TO_PX,
            }}
          >
            {page.index === 0 ? null : (
              <header className="rpt-running-header">
                <span>{meta.title}</span>
                <span dir="ltr">{meta.number}</span>
                <span dir="ltr">{meta.sessionLabel}</span>
              </header>
            )}
            <div className="rpt-content">
              {page.blocks.map((placed: PlacedBlock, position: number) => (
                <div className="rpt-block" key={`${placed.block.id}-${position}`}>
                  <Block
                    block={placed.block}
                    rowFrom={placed.rowFrom}
                    rowTo={placed.rowTo}
                    continued={placed.continued}
                    continuedLabel={continuedLabel}
                  />
                </div>
              ))}
            </div>
            <footer className="rpt-footer">
              <span dir="ltr">{meta.number}</span>
              <span>
                {t('reports.document.page', { page: page.index + 1, total: pages.length })}
              </span>
              <span dir="ltr">{t('reports.document.revision', { revision: meta.revision })}</span>
            </footer>
          </section>
        ))}
      </div>
    ),
    [pages, scale, meta, t, continuedLabel],
  );

  const frameHeight =
    pages.length === 0
      ? 0
      : (pages.length * PAGE_HEIGHT_PX + (pages.length - 1) * SHEET_GAP_PX) * scale;

  return (
    <>
      <div className="rpt-viewport" ref={viewportRef}>
        <div className="rpt-frame" style={{ height: frameHeight }}>
          {sheets}
        </div>
        {/* Hidden layer used to measure every block at the exact content width. */}
        <div
          className="rpt-measure"
          ref={measureRef}
          aria-hidden
          style={{ width: CONTENT_WIDTH_PX }}
        >
          {blocks.map((block) => (
            <div className="rpt-block" key={block.id} data-block-id={block.id}>
              <Block block={block} />
            </div>
          ))}
        </div>
      </div>
      {createPortal(<div className="rpt-print-root">{sheets}</div>, document.body)}
    </>
  );
}
