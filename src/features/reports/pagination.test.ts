import { describe, expect, it } from 'vitest';
import type { ReportBlock } from './blocks';
import { paginate, type BlockMeasurement } from './pagination';

/**
 * Pagination of a calibration document: blocks are distributed over A4 pages
 * according to their measured height. The tests use simple synthetic heights.
 */

function paragraph(id: string): ReportBlock {
  return { id, type: 'paragraph', text: id };
}

function heading(id: string): ReportBlock {
  return { id, type: 'heading', text: id, level: 1 };
}

function table(id: string, rows: number): ReportBlock {
  return {
    id,
    type: 'table',
    columns: [{ key: 'a', label: 'A' }],
    rows: Array.from({ length: rows }, (_, index) => ({ a: `r${index}` })),
  };
}

function measure(heights: Record<string, number>): Map<string, BlockMeasurement> {
  return new Map(Object.entries(heights).map(([id, height]) => [id, { height }]));
}

const PAGE = 1000;
const available = (): number => PAGE;

describe('paginate', () => {
  it('fills a page and continues on the next one', () => {
    const blocks = [paragraph('a'), paragraph('b'), paragraph('c')];
    const pages = paginate(blocks, measure({ a: 400, b: 400, c: 400 }), available);

    expect(pages).toHaveLength(2);
    expect(pages[0]?.blocks.map((placed) => placed.block.id)).toEqual(['a', 'b']);
    expect(pages[1]?.blocks.map((placed) => placed.block.id)).toEqual(['c']);
  });

  it('treats a block without measurement as empty', () => {
    const pages = paginate([paragraph('a'), paragraph('b')], new Map(), available);
    expect(pages).toHaveLength(1);
    expect(pages[0]?.blocks).toHaveLength(2);
  });

  it('starts a new page at an explicit page break and drops a trailing empty page', () => {
    const blocks: ReportBlock[] = [
      paragraph('a'),
      { id: 'break', type: 'pageBreak' },
      paragraph('b'),
      { id: 'break2', type: 'pageBreak' },
    ];
    const pages = paginate(blocks, measure({ a: 10, b: 10 }), available);

    expect(pages).toHaveLength(2);
    expect(pages.map((page) => page.index)).toEqual([0, 1]);
    expect(pages[1]?.blocks.map((placed) => placed.block.id)).toEqual(['b']);
  });

  it('keeps a heading with the beginning of the block that follows it', () => {
    const blocks = [paragraph('a'), heading('h'), paragraph('b')];
    // 940 + 20 + 30 + 20 + 40 = 1050 > 1000: the heading moves with its paragraph.
    const pages = paginate(blocks, measure({ a: 940, h: 30, b: 40 }), available);

    expect(pages[0]?.blocks.map((placed) => placed.block.id)).toEqual(['a']);
    expect(pages[1]?.blocks.map((placed) => placed.block.id)).toEqual(['h', 'b']);
  });

  it('splits a long table by rows and repeats its header on every page', () => {
    const measurements = new Map<string, BlockMeasurement>([
      ['t', { height: 60 + 10 * 200, overhead: 60, rowHeights: Array(10).fill(200) }],
    ]);
    const pages = paginate([table('t', 10)], measurements, available);

    // Four rows fit on the first page (60 + 4 × 200 = 860); the same on the second.
    expect(pages).toHaveLength(3);
    expect(pages[0]?.blocks[0]).toMatchObject({
      rowFrom: 0,
      rowTo: 4,
      continued: false,
      continues: true,
    });
    expect(pages[1]?.blocks[0]).toMatchObject({
      rowFrom: 4,
      rowTo: 8,
      continued: true,
      continues: true,
    });
    expect(pages[2]?.blocks[0]).toMatchObject({
      rowFrom: 8,
      rowTo: 10,
      continued: true,
      continues: false,
    });
  });

  it('continues a table on the page where the previous block ended', () => {
    const measurements = new Map<string, BlockMeasurement>([
      ['a', { height: 500 }],
      ['t', { height: 40 + 6 * 100, overhead: 40, rowHeights: Array(6).fill(100) }],
    ]);
    const pages = paginate([paragraph('a'), table('t', 6)], measurements, available);

    // 500 + 6 + 40 = 546; four rows fit (940), two rows move to the next page.
    expect(pages).toHaveLength(2);
    expect(pages[0]?.blocks[1]).toMatchObject({ rowFrom: 0, rowTo: 4, continues: true });
    expect(pages[1]?.blocks[0]).toMatchObject({ rowFrom: 4, rowTo: 6, continued: true });
  });

  it('places a row that is taller than a page instead of looping', () => {
    const measurements = new Map<string, BlockMeasurement>([
      ['t', { height: 20 + 3000, overhead: 20, rowHeights: [3000] }],
    ]);
    const pages = paginate([table('t', 1)], measurements, available);

    expect(pages).toHaveLength(1);
    expect(pages[0]?.blocks[0]).toMatchObject({ rowFrom: 0, rowTo: 1 });
  });
});
