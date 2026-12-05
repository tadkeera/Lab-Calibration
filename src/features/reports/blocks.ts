/**
 * Blocks of a calibration document.
 *
 * A document is a flat list of blocks. The paginator distributes the blocks over
 * A4 pages; the view renders them. Nothing is computed here: every value is text
 * that was read from a stored record.
 */

export interface TableColumn {
  key: string;
  label: string;
  /** CSS width, e.g. `18%`. */
  width?: string;
  align?: 'start' | 'end' | 'center';
  /** Latin content (numbers, identifiers): always laid out left to right. */
  ltr?: boolean;
}

export interface KeyValueRow {
  label: string;
  value: string;
  ltr?: boolean;
}

export interface SignatureField {
  label: string;
  name: string;
  date: string;
}

export type DecisionTone = 'pass' | 'fail' | 'pending' | 'neutral';

export type ReportBlock =
  | { id: string; type: 'letterhead' }
  | { id: string; type: 'title'; text: string; subtitle: string }
  | { id: string; type: 'heading'; text: string; level: 1 | 2 | 3 }
  | { id: string; type: 'paragraph'; text: string; tone?: 'normal' | 'muted' | 'notice' }
  | {
      id: string;
      type: 'decision';
      label: string;
      value: string;
      tone: DecisionTone;
      note?: string;
    }
  | { id: string; type: 'keyValues'; rows: KeyValueRow[] }
  | {
      id: string;
      type: 'table';
      caption?: string;
      columns: TableColumn[];
      rows: Record<string, string>[];
    }
  | {
      id: string;
      type: 'image';
      /** Data URL of the image, or `null` when it could not be rendered. */
      src: string | null;
      alt: string;
      caption?: string;
      notes?: string[];
      heightMm: number;
    }
  | { id: string; type: 'signatures'; fields: SignatureField[] }
  | { id: string; type: 'spacer'; heightMm: number }
  | { id: string; type: 'pageBreak' };
