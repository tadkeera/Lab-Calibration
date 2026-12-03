import type { ReactNode } from 'react';
import { Tag } from 'antd';
import type { Tone } from '@/theme/tokens';
import styles from './StatusTag.module.css';

export interface StatusTagProps {
  tone: Tone;
  label: ReactNode;
  /** An icon keeps the state readable without relying on colour alone. */
  icon?: ReactNode;
  title?: string;
}

/** A compact, colour-and-icon coded state label. */
export function StatusTag({ tone, label, icon, title }: StatusTagProps) {
  return (
    <Tag className={styles.tag} data-tone={tone} icon={icon} title={title}>
      {label}
    </Tag>
  );
}
