import { SEED_AUTHORED_AT, SYSTEM_ACTOR } from '@/domain/identity/seed';
import type { CalibrationMethod } from './types';

export const HPLC_METHOD_ID = 'method-hplc-calibration';

/**
 * The calibration method reconstructed from the revised working template.
 *
 * It is deliberately `DRAFT`: the source identifies a Shimadzu HPLC LC-2030 PLUS and
 * is not an approved procedure. The method must be verified and approved for each
 * instrument before it can support an official calibration decision.
 */
export const CALIBRATION_METHOD_SEED: CalibrationMethod[] = [
  {
    id: HPLC_METHOD_ID,
    code: 'HPLC-CAL-9T',
    title: 'HPLC Calibration Method – Nine Tests',
    titleAr: 'طريقة معايرة HPLC – الاختبارات التسعة',
    version: '1.0-DRAFT',
    instrumentType: 'HPLC',
    applicableManufacturers: ['Shimadzu'],
    applicableModels: ['LC-2030 PLUS'],
    status: 'DRAFT',
    sourceDocumentId: 'doc-hplc-9-tests-en-revised',
    sourcePages: '3–31',
    approvedBy: null,
    approvedByName: null,
    approvalDate: null,
    notes:
      'Reconstructed from the revised working template (HPLC 9 Tests, pages 3–31). The source ' +
      'identifies a Shimadzu HPLC LC-2030 PLUS. This method is not approved and must be verified ' +
      'and approved for each instrument model before official use.',
    createdAt: SEED_AUTHORED_AT,
    createdBy: SYSTEM_ACTOR.userId,
    createdByName: SYSTEM_ACTOR.userName,
  },
];
