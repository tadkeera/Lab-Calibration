import { localized } from '@/domain/shared/localized';
import type { LocalizedText } from '@/domain/shared/types';
import { createLinearityModule } from './linearity';
import type { TestRowDefinition } from '../types';

/**
 * HPLC-06 — Detector Linearity.
 *
 * Five caffeine standards (10–50 ppm) prepared from the 1000 ppm stock. Peak area is
 * regressed on concentration; acceptance is evaluated on Pearson r.
 */

const CONCENTRATIONS = [10, 20, 30, 40, 50] as const;

const CONCENTRATION = localized('Concentration', 'التركيز');
const PEAK_AREA = localized('Peak area', 'مساحة القمة');

function levelLabel(concentration: number): LocalizedText {
  return localized(`${concentration} ppm`, `${concentration} جزء بالمليون`);
}

const rows: TestRowDefinition[] = CONCENTRATIONS.map((concentration, index) => ({
  rowKey: `LVL-${String(index + 1).padStart(2, '0')}`,
  sequence: index + 1,
  label: levelLabel(concentration),
  fixed: { concentrationPpm: concentration },
}));

export const hplc06 = createLinearityModule({
  code: 'HPLC-06',
  tableTitle: localized(
    'Five concentration levels — peak area against concentration',
    'خمسة مستويات تركيز — مساحة القمة مقابل التركيز',
  ),
  fields: [
    {
      key: 'stockConcentrationPpm',
      label: localized('Stock standard concentration', 'تركيز المحلول القياسي الأصلي'),
      type: 'number',
      unit: 'ppm',
      required: true,
      defaultValue: 1000,
      gt: 0,
      lte: 1000000,
    },
    {
      key: 'diluent',
      label: localized('Diluent', 'المذيب'),
      type: 'text',
      required: false,
      defaultValue: 'Water',
    },
    {
      key: 'conditionsVerified',
      label: localized(
        'The chromatographic conditions are those of the precision test and have been verified against the approved method',
        'الظروف الكروماتوغرافية هي نفسها ظروف اختبار التكرارية وتم التحقق منها مقابل الطريقة المعتمدة',
      ),
      type: 'boolean',
      required: true,
      mustBeTrue: true,
    },
  ],
  rows,
  x: { key: 'concentrationPpm', label: CONCENTRATION, unit: 'ppm' },
  y: { key: 'peakArea', label: PEAK_AREA, unit: 'AU' },
  extraColumns: [
    {
      key: 'chromatogramId',
      label: localized('Chromatogram ID', 'معرّف الكروماتوغرام'),
      kind: 'text',
      editable: true,
      required: true,
      width: 180,
    },
    {
      key: 'preparationReference',
      label: localized('Standard preparation reference', 'مرجع تحضير المحلول القياسي'),
      kind: 'text',
      editable: true,
      required: false,
      width: 200,
    },
  ],
  curveTitle: localized('Detector Linearity Curve', 'منحنى خطية الكاشف'),
  residualTitle: localized('Detector Linearity — Residual Plot', 'خطية الكاشف — مخطط البواقي'),
  graphPrefix: 'DETECTOR',
});
