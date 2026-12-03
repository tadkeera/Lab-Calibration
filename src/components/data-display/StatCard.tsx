import type { CSSProperties, ReactNode } from 'react';
import { cx } from '@/core/utils/cx';
import styles from './StatCard.module.css';

export interface StatCardProps {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  /** Accent colour of the side bar and icon tile. */
  accent?: string;
  onClick?: () => void;
  loading?: boolean;
}

/** A compact key-figure tile used on the dashboard and registry pages. */
export function StatCard({ label, value, hint, icon, accent, onClick, loading }: StatCardProps) {
  const style = accent ? ({ '--stat-accent': accent } as CSSProperties) : undefined;
  const interactiveProps = onClick
    ? {
        role: 'button',
        tabIndex: 0,
        onClick,
        onKeyDown: (event: React.KeyboardEvent) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onClick();
          }
        },
      }
    : {};

  return (
    <div
      className={cx(styles.card, onClick && styles.interactive)}
      style={style}
      {...interactiveProps}
    >
      <span className={styles.accent} aria-hidden="true" />
      <div className={styles.top}>
        <span className={styles.label}>{label}</span>
        {icon ? <span className={styles.icon}>{icon}</span> : null}
      </div>
      <div className={styles.value}>{loading ? '…' : value}</div>
      {hint ? <div className={styles.hint}>{hint}</div> : null}
    </div>
  );
}
