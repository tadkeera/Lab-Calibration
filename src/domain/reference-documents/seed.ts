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
    title:
      'HPLC Calibration – Nine Tests – Instructions, Equations, Data-Entry Forms & Graph Templates',
    titleAr:
      'معايرة HPLC – الاختبارات التسعة – التعليمات والمعادلات ونماذج إدخال البيانات وقوالب الرسوم',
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
      'The PDF was supplied by the laboratory on 2026-12-04 and inspected; every seeded page ' +
      'reference and quotation was verified against it. The file itself is not distributed with ' +
      'the application: attach it to this record so that reviewers can open the cited pages. ' +
      'The document states that it is a working template, not an approved SOP.',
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
      'page references. It is recorded as the document in which each requirement was first ' +
      'transcribed. The specification is held by the project owner and is not distributed with ' +
      'the application.',
    createdAt: SEED_AUTHORED_AT,
    createdBy: SYSTEM_ACTOR.userId,
    createdByName: SYSTEM_ACTOR.userName,
  },
];
