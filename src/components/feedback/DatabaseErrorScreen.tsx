import { Alert, Button } from 'antd';
import { useTranslation } from 'react-i18next';
import { OfficialHeader } from '@/components/branding/OfficialHeader';
import styles from './DatabaseErrorScreen.module.css';

interface DatabaseErrorScreenProps {
  message: string;
  onRetry: () => void;
}

export function DatabaseErrorScreen({ message, onRetry }: DatabaseErrorScreenProps) {
  const { t } = useTranslation();
  return (
    <div className={styles.screen}>
      <OfficialHeader variant="compact" />
      <div className={styles.content}>
        <Alert
          type="error"
          showIcon
          message={t('app.databaseErrorTitle')}
          description={
            <>
              <p className={styles.detail}>{message}</p>
              <p>{t('app.databaseErrorHint')}</p>
            </>
          }
        />
        <Button type="primary" onClick={onRetry}>
          {t('app.retry')}
        </Button>
      </div>
    </div>
  );
}
