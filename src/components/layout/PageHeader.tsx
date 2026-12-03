import type { ReactNode } from 'react';
import styles from './PageHeader.module.css';

export interface PageHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  icon?: ReactNode;
  /** Status tags or badges rendered next to the title. */
  tags?: ReactNode;
  /** Primary and secondary actions. */
  extra?: ReactNode;
}

/** Consistent page title block used by every module. */
export function PageHeader({ title, subtitle, icon, tags, extra }: PageHeaderProps) {
  return (
    <div className={styles.header}>
      <div className={styles.identity}>
        {icon ? <div className={styles.icon}>{icon}</div> : null}
        <div className={styles.text}>
          <div className={styles.titleRow}>
            <h1 className={styles.title}>{title}</h1>
            {tags}
          </div>
          {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}
        </div>
      </div>
      {extra ? <div className={styles.extra}>{extra}</div> : null}
    </div>
  );
}
