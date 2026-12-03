import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { BRAND_ASSETS, ORGANIZATION } from '@/core/config/organization';
import { cx } from '@/core/utils/cx';
import styles from './OfficialHeader.module.css';

export interface OfficialHeaderProps {
  /**
   * `compact` is the application header; `full` is the letterhead printed on
   * reports and calibration certificates (it scales with its container width).
   */
  variant?: 'compact' | 'full';
  /** Content rendered inside the navy band (application toolbar). */
  toolbar?: ReactNode;
  className?: string;
}

/**
 * The official bilingual letterhead of the National Quality Control Laboratory.
 *
 * The wording is fixed (see `core/config/organization.ts`) and the arrangement
 * follows the laboratory's letterhead: navy band, English block on the left, the
 * emblem in the centre, Arabic block on the right and the teal rule underneath.
 */
export function OfficialHeader({ variant = 'compact', toolbar, className }: OfficialHeaderProps) {
  const { t } = useTranslation();

  return (
    <header
      className={cx(styles.root, styles[variant], className)}
      data-testid="official-header"
      data-variant={variant}
    >
      <div className={styles.container}>
        <div className={styles.bar} data-testid="official-header-bar">
          {toolbar}
        </div>
        <div className={styles.body}>
          <div className={styles.english} lang="en" dir="ltr" data-testid="official-header-en">
            {ORGANIZATION.letterhead.en.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
          <div className={styles.emblem}>
            <img src={BRAND_ASSETS.emblem} alt={t('common.emblemAlt')} />
          </div>
          <div className={styles.arabic} lang="ar" dir="rtl" data-testid="official-header-ar">
            {ORGANIZATION.letterhead.ar.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        </div>
        <div className={styles.rule} />
      </div>
    </header>
  );
}
