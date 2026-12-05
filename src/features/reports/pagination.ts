import type { ReportBlock } from './blocks';
import { PAGE_GEOMETRY } from './layout';

/**
 * Distribution of the blocks of a document over pages.
 *
 * The function is pure: it receives the measured height of every block and returns
 * the pages. A table that does not fit on the remaining space is split by rows and
 * its header is repeated on the next page; a heading is never left alone at the
 * bottom of a page.
 */

export interface BlockMeasurement {
  /** Height of the whole block in pixels. */
  height: number;
  /** Tables only: the height of everything except the rows (caption, header, borders). */
  overhead?: number;
  /** Tables only: the height of each row. */
  rowHeights?: number[];
}

export interface PlacedBlock {
  block: ReportBlock;
  /** Tables only: first and last row (exclusive) shown in this chunk. */
  rowFrom: number;
  rowTo: number;
  /** This chunk continues a table that started on an earlier page. */
  continued: boolean;
  /** This table continues on the next page. */
  continues: boolean;
}

export interface ReportPage {
  index: number;
  blocks: PlacedBlock[];
}

const GAP = PAGE_GEOMETRY.blockGapPx;

/** Height of the first part of a block: what must fit to start it on a page. */
function firstChunkHeight(block: ReportBlock, measurement: BlockMeasurement): number {
  if (block.type === 'table' && measurement.rowHeights) {
    return (measurement.overhead ?? measurement.height) + (measurement.rowHeights[0] ?? 0);
  }
  return measurement.height;
}

export function paginate(
  blocks: readonly ReportBlock[],
  measurements: ReadonlyMap<string, BlockMeasurement>,
  availableHeight: (pageIndex: number) => number,
): ReportPage[] {
  const pages: ReportPage[] = [{ index: 0, blocks: [] }];
  let used = 0;

  const current = (): ReportPage => pages[pages.length - 1] as ReportPage;
  const newPage = (): void => {
    pages.push({ index: pages.length, blocks: [] });
    used = 0;
  };
  const place = (block: ReportBlock, extra: Partial<PlacedBlock> = {}): void => {
    current().blocks.push({
      block,
      rowFrom: 0,
      rowTo: block.type === 'table' ? block.rows.length : 0,
      continued: false,
      continues: false,
      ...extra,
    });
  };

  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index] as ReportBlock;

    if (block.type === 'pageBreak') {
      if (current().blocks.length > 0) newPage();
      continue;
    }

    const measurement = measurements.get(block.id) ?? { height: 0 };
    const height = measurement.height;
    const limit = (): number => availableHeight(current().index);

    // A heading stays with the beginning of the block that follows it.
    if (block.type === 'heading') {
      let following = 0;
      for (let next = index + 1; next < blocks.length; next += 1) {
        const candidate = blocks[next] as ReportBlock;
        if (candidate.type === 'pageBreak') break;
        if (candidate.type === 'spacer') continue;
        const candidateMeasurement = measurements.get(candidate.id);
        following = candidateMeasurement
          ? Math.min(firstChunkHeight(candidate, candidateMeasurement), 120)
          : 0;
        break;
      }
      if (current().blocks.length > 0 && used + height + GAP + following > limit()) newPage();
      place(block);
      used += height + GAP;
      continue;
    }

    // A table is split by rows; the header is repeated on every page.
    if (block.type === 'table' && measurement.rowHeights && block.rows.length > 0) {
      const overhead = measurement.overhead ?? 0;
      const rowHeights = measurement.rowHeights;
      let from = 0;
      let firstChunk = true;
      while (from < rowHeights.length) {
        let space = limit() - used - GAP;
        if (space < overhead + (rowHeights[from] as number) && current().blocks.length > 0) {
          newPage();
          space = limit() - used - GAP;
        }
        let to = from;
        let total = overhead;
        while (to < rowHeights.length && total + (rowHeights[to] as number) <= space) {
          total += rowHeights[to] as number;
          to += 1;
        }
        // A single row that is taller than a page is placed anyway; it is clipped.
        if (to === from) to = from + 1;
        const chunkHeight = rowHeights.slice(from, to).reduce((sum, value) => sum + value, 0);
        place(block, {
          rowFrom: from,
          rowTo: to,
          continued: !firstChunk,
          continues: to < rowHeights.length,
        });
        used += overhead + chunkHeight + GAP;
        from = to;
        firstChunk = false;
        if (from < rowHeights.length) newPage();
      }
      continue;
    }

    // Every other block is placed as a whole.
    if (current().blocks.length > 0 && used + height + GAP > limit()) newPage();
    place(block);
    used += height + GAP;
  }

  // A trailing page break must not produce an empty page.
  return pages.filter((page, index) => index === 0 || page.blocks.length > 0);
}
