import { MM_TO_PX, PAGE_GEOMETRY } from './layout';

/**
 * PDF of a calibration document.
 *
 * Every A4 sheet is rasterized exactly as it is laid out and placed on a PDF page of
 * the same size. The result is a faithful image of the document: typography, tables
 * and charts are identical to the screen and to the print output. Text in the PDF is
 * not selectable, because the pages are images.
 */

export interface PdfProgress {
  page: number;
  total: number;
}

export interface RenderPdfOptions {
  /** Pixel ratio of each page image; 2 corresponds to 192 dpi. */
  scale?: number;
  onProgress?: (progress: PdfProgress) => void;
  isCancelled?: () => boolean;
  /** Document properties written into the PDF. */
  title?: string;
  subject?: string;
  author?: string;
}

export async function renderSheetsToPdf(
  sheets: HTMLElement,
  options: RenderPdfOptions = {},
): Promise<Blob> {
  const pages = Array.from(sheets.querySelectorAll<HTMLElement>('.rpt-page'));
  if (pages.length === 0) throw new Error('The document has no page to export');

  // The PDF library and the rasterizer are loaded on demand: they are only needed
  // when a document is exported, and they are large.
  const [{ jsPDF }, { domToPng }] = await Promise.all([
    import('jspdf'),
    import('modern-screenshot'),
  ]);

  const scale = options.scale ?? 2;
  const width = PAGE_GEOMETRY.widthMm * MM_TO_PX;
  const height = PAGE_GEOMETRY.heightMm * MM_TO_PX;
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  if (options.title) {
    pdf.setProperties({
      title: options.title,
      subject: options.subject ?? '',
      author: options.author ?? '',
      creator: 'SBDMA Laboratory Calibration Management System',
    });
  }

  for (let index = 0; index < pages.length; index += 1) {
    if (options.isCancelled?.()) throw new Error('The export was cancelled');
    options.onProgress?.({ page: index + 1, total: pages.length });
    // Each page allocates large temporary buffers (the page bitmap and its
    // uncompressed pixels). Yielding to the event loop between pages lets the
    // browser reclaim them and repaint the progress indicator.
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
    const image = await domToPng(pages[index] as HTMLElement, {
      width,
      height,
      scale,
      backgroundColor: '#ffffff',
      style: { transform: 'none', boxShadow: 'none', margin: '0' },
    });
    if (index > 0) pdf.addPage('a4', 'portrait');
    pdf.addImage(
      image,
      'PNG',
      0,
      0,
      PAGE_GEOMETRY.widthMm,
      PAGE_GEOMETRY.heightMm,
      `page-${index + 1}`,
      'FAST',
    );
  }
  return pdf.output('blob');
}
