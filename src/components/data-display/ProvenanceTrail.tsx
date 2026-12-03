import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ExperimentOutlined, FileTextOutlined, SafetyCertificateOutlined } from '@ant-design/icons';
import { formatDate } from '@/core/utils/format';
import { CriterionStatusTag, OriginTag } from '@/components/status/DomainTags';
import type { AcceptanceCriterion } from '@/domain/criteria/types';
import styles from './ProvenanceTrail.module.css';

export interface ProvenanceTrailProps {
  criterion: AcceptanceCriterion;
  /** Whether the source document file is attached in the application. */
  sourceFileAttached: boolean;
  /** Optional action rendered under the source step (for example "Open document"). */
  sourceAction?: ReactNode;
}

interface TrailStep {
  key: string;
  label: string;
  icon: ReactNode;
  value: ReactNode;
  meta: ReactNode;
}

/**
 * Shows where an acceptance limit comes from and whether it may support an official
 * decision: source document and page → method version → origin → approval state.
 */
export function ProvenanceTrail({
  criterion,
  sourceFileAttached,
  sourceAction,
}: ProvenanceTrailProps) {
  const { t } = useTranslation();

  const steps: TrailStep[] = [
    {
      key: 'source',
      label: t('criteria.provenance.source'),
      icon: <FileTextOutlined />,
      value: criterion.sourceDocumentCode,
      meta: (
        <>
          <div>
            {t('criteria.provenance.pages')}: {criterion.sourcePages}
            {criterion.sourceSection ? ` · ${criterion.sourceSection}` : ''}
          </div>
          <div>
            {t('criteria.provenance.revision')}: {criterion.sourceRevision}
          </div>
          <div>
            {sourceFileAttached
              ? t('criteria.provenance.fileAttached')
              : t('criteria.provenance.fileMissing')}
          </div>
          {sourceAction}
        </>
      ),
    },
    {
      key: 'method',
      label: t('criteria.provenance.method'),
      icon: <ExperimentOutlined />,
      value: criterion.methodCode,
      meta: (
        <div>
          {t('criteria.provenance.methodVersion')}: {criterion.methodVersion}
        </div>
      ),
    },
    {
      key: 'origin',
      label: t('criteria.provenance.origin'),
      icon: <SafetyCertificateOutlined />,
      value: <OriginTag origin={criterion.origin} />,
      meta: <div>{t(`criteria.originHelp.${criterion.origin}`)}</div>,
    },
    {
      key: 'approval',
      label: t('criteria.provenance.approval'),
      icon: <SafetyCertificateOutlined />,
      value: <CriterionStatusTag status={criterion.approvalStatus} />,
      meta:
        criterion.approvalStatus === 'APPROVED' ? (
          <>
            <div>
              {t('common.approvedBy')}: {criterion.approvedByName ?? '—'}
            </div>
            <div>
              {t('common.approvalDate')}: {formatDate(criterion.approvalDate)}
            </div>
          </>
        ) : (
          <div>{t(`criteria.statusHelp.${criterion.approvalStatus}`)}</div>
        ),
    },
  ];

  return (
    <ol className={styles.trail} data-testid="provenance-trail">
      {steps.map((step) => (
        <li className={styles.step} key={step.key}>
          <span className={styles.label}>
            {step.icon}
            {step.label}
          </span>
          <span className={styles.value}>{step.value}</span>
          <span className={styles.meta}>{step.meta}</span>
        </li>
      ))}
    </ol>
  );
}
