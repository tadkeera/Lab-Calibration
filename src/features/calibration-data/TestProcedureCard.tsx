import { Collapse, Space, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { useLanguage } from '@/core/i18n/useLanguage';
import { getTestContent } from '@/domain/calibration/engine/testContent';
import { getTestDefinition } from '@/domain/calibration/testDefinitions';
import { AMBIGUITY_REGISTER } from '@/domain/criteria/ambiguityRegister';
import { pickText } from '@/domain/shared/localized';

const { Text, Paragraph } = Typography;

/**
 * Purpose, materials, procedure, equations, technical notes and open ambiguities of a
 * test. The English wording follows the authoritative reference.
 */
export function TestProcedureCard({
  testCode,
}: {
  testCode: Parameters<typeof getTestContent>[0];
}) {
  const { t } = useTranslation();
  const lang = useLanguage();
  const definition = getTestDefinition(testCode);
  const content = getTestContent(testCode);
  const ambiguities = AMBIGUITY_REGISTER.filter((entry) => entry.tests.includes(testCode));

  return (
    <Space direction="vertical" size={8} style={{ width: '100%' }}>
      <Paragraph style={{ marginBottom: 0 }}>
        <Text strong>{t('dataEntry.purpose')}: </Text>
        {pickText(definition.purpose, lang)}
      </Paragraph>
      <Paragraph type="secondary" style={{ marginBottom: 0 }}>
        <Text strong>{t('dataEntry.structure')}: </Text>
        {pickText(definition.structure, lang)} · {t('common.pages')}: {definition.sourcePages}
      </Paragraph>

      <Collapse
        size="small"
        items={[
          {
            key: 'procedure',
            label: t('dataEntry.procedure'),
            children: (
              <ol style={{ margin: 0, paddingInlineStart: 20 }}>
                {content.procedure.map((step, index) => (
                  <li key={index}>{pickText(step, lang)}</li>
                ))}
              </ol>
            ),
          },
          {
            key: 'materials',
            label: t('dataEntry.materials'),
            children: (
              <ul style={{ margin: 0, paddingInlineStart: 20 }}>
                {content.materials.map((item, index) => (
                  <li key={index}>{pickText(item, lang)}</li>
                ))}
              </ul>
            ),
          },
          {
            key: 'equations',
            label: t('dataEntry.equations'),
            children: (
              <ul style={{ margin: 0, paddingInlineStart: 20, fontFamily: 'monospace' }}>
                {content.equations.map((equation) => (
                  <li key={equation}>{equation}</li>
                ))}
              </ul>
            ),
          },
          {
            key: 'notes',
            label: t('dataEntry.technicalNotes'),
            children: (
              <ul style={{ margin: 0, paddingInlineStart: 20 }}>
                {content.technicalNotes.map((note, index) => (
                  <li key={index}>{pickText(note, lang)}</li>
                ))}
              </ul>
            ),
          },
          ...(ambiguities.length > 0
            ? [
                {
                  key: 'ambiguities',
                  label: `${t('dataEntry.ambiguities')} (${ambiguities.length})`,
                  children: (
                    <ul style={{ margin: 0, paddingInlineStart: 20 }}>
                      {ambiguities.map((entry) => (
                        <li key={entry.id}>
                          <Text strong>{entry.id}</Text> — {pickText(entry.title, lang)}.{' '}
                          <Text type="secondary">{pickText(entry.decisionRequired, lang)}</Text>
                        </li>
                      ))}
                    </ul>
                  ),
                },
              ]
            : []),
        ]}
      />
    </Space>
  );
}
