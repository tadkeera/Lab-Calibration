import { SEED_AUTHORED_AT, SYSTEM_ACTOR } from '@/domain/identity/seed';
import type { ReferenceDocument } from './types';

/**
 * Controlled source documents known to the application at installation time.
 *
 * Both documents are configuration, not laboratory data: they describe where the
 * requirements come from. No file is attached until a user uploads it.
 */
export const REFERENCE_DOCUMENT_SEED: ReferenceDocument[] = [
  {
    id: 'doc-hplc-9-tests-en-revised',
    code: 'HPLC-9-TESTS-EN-REVISED',
    title: 'HPLC 9 Tests – Instructions and Data Entry Forms (EN) – REVISED',
    titleAr: 'اختبارات HPLC التسعة – التعليمات ونماذج إدخال البيانات (إنجليزي) – النسخة المنقحة',
    revision: 'REVISED',
    language: 'en',
    pageCount: 32,
    issuedDate: null,
    effectiveDate: null,
    documentStatus: 'WORKING_TEMPLATE',
    fileName: null,
    attachmentId: null,
    sha256: null,
    notes:
      'Mandatory primary technical reference for the HPLC calibration module (32 pages). ' +
      'The PDF file was not supplied with the project, so page references are taken from the ' +
      'master engineering prompt, which transcribes this document. Upload the PDF to verify ' +
      'every page reference and quotation. The document is a technical working template, not ' +
      'an approved SOP.',
    createdAt: SEED_AUTHORED_AT,
    createdBy: SYSTEM_ACTOR.userId,
    createdByName: SYSTEM_ACTOR.userName,
  },
  {
    id: 'doc-master-engineering-prompt',
    code: 'MASTER-ENGINEERING-PROMPT',
    title: 'Master Engineering Prompt – SBDMA Laboratory Device Calibration Management System',
    titleAr: 'البرومبت الهندسي الرئيسي – نظام إدارة معايرة الأجهزة المخبرية',
    revision: '2026-12-04',
    language: 'en',
    pageCount: null,
    issuedDate: '2026-12-04',
    effectiveDate: null,
    documentStatus: 'DRAFT',
    fileName: null,
    attachmentId: null,
    sha256: null,
    notes:
      'Engineering specification supplied by the project owner. Sections 10–18 transcribe the ' +
      'nine tests, their equations and acceptance criteria from the revised PDF together with ' +
      'page references. Used as the transcription source until the PDF is inspected. A copy is ' +
      'kept in docs/reference/ of the repository.',
    createdAt: SEED_AUTHORED_AT,
    createdBy: SYSTEM_ACTOR.userId,
    createdByName: SYSTEM_ACTOR.userName,
  },
];
