/**
 * Official organization identity.
 *
 * The wording is fixed by the laboratory and is used verbatim on the application
 * letterhead, on calibration reports and on calibration certificates. Do not change
 * these strings without written authorization from the laboratory.
 */
import emblemUrl from '@/assets/brand/sbdmay-emblem.webp';
export const ORGANIZATION = {
  appName: 'SBDMA Laboratory Calibration Management System',
  appShortName: 'SBDMA Calibration',
  primaryModule: 'LAB DEVICE',
  acronym: 'SBDMA',
  location: {
    en: 'Aden – Yemen',
    ar: 'عدن – اليمن',
  },
  /** The four official letterhead lines, top to bottom. */
  letterhead: {
    en: [
      'Republic of Yemen',
      'Ministry of Public Health and Population',
      'Supreme Board for Drugs & Medical Appliances',
      'National Quality Control Laboratory - ADEN',
    ],
    ar: [
      'الجمهورية اليمنية',
      'وزارة الصحة العامة والسكان',
      'الهيئة العليا للأدوية والمستلزمات الطبية',
      'المختبر الوطني للرقابة الدوائية - عدن',
    ],
  },
} as const;

export const BRAND_ASSETS = {
  emblem: emblemUrl,
} as const;
