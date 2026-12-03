import { Spin } from 'antd';
import { useTranslation } from 'react-i18next';
import { ORGANIZATION } from '@/core/config/organization';
import { OfficialHeader } from '@/components/branding/OfficialHeader';
import styles from './AppLoadingScreen.module.css';

export function AppLoadingScreen({ message }: { message?: string }) {
  const { t } = useTranslation();
  return (
    <div className={styles.screen}>
      <OfficialHeader variant="compact" />
      <div className={styles.content} role="status" aria-live="polite">
        <Spin size="large" />
        <p className={styles.message}>{message ?? t('common.loading')}</p>
        <p className={styles.hint}>{ORGANIZATION.appName}</p>
      </div>
    </div>
  );
}
