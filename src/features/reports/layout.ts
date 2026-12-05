/**
 * Geometry of the document pages.
 *
 * A page is an A4 sheet laid out in CSS millimetres. The same numbers are used by
 * the stylesheet (millimetres) and by the pagination (pixels at 96 dpi), so a block
 * that is measured for pagination has exactly the height it will occupy on the page.
 */
export const MM_TO_PX = 96 / 25.4;

export const PAGE_GEOMETRY = {
  widthMm: 210,
  heightMm: 297,
  marginTopMm: 14,
  marginBottomMm: 14,
  marginInlineMm: 16,
  /** Band reserved at the bottom of every page for the footer. */
  footerMm: 9,
  /** Band reserved at the top of every page after the first for the running header. */
  runningHeaderMm: 13,
  /** Vertical space between two blocks. */
  blockGapPx: 6,
} as const;

/** Width of the content column in pixels. */
export const CONTENT_WIDTH_PX =
  (PAGE_GEOMETRY.widthMm - 2 * PAGE_GEOMETRY.marginInlineMm) * MM_TO_PX;

/** Height available for blocks on the first page (no running header). */
export const CONTENT_HEIGHT_PX =
  (PAGE_GEOMETRY.heightMm -
    PAGE_GEOMETRY.marginTopMm -
    PAGE_GEOMETRY.marginBottomMm -
    PAGE_GEOMETRY.footerMm) *
  MM_TO_PX;

/** Height of the running header of the following pages. */
export const RUNNING_HEADER_PX = PAGE_GEOMETRY.runningHeaderMm * MM_TO_PX;

/** Height available for blocks on a page. */
export function availableHeight(pageIndex: number): number {
  return pageIndex === 0 ? CONTENT_HEIGHT_PX : CONTENT_HEIGHT_PX - RUNNING_HEADER_PX;
}
