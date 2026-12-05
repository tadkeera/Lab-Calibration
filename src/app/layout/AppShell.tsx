import { useCallback, useEffect, useState } from 'react';
import { Drawer, Layout } from 'antd';
import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router-dom';
import { AppToolbar } from '@/app/layout/AppToolbar';
import { NavigationMenu } from '@/app/layout/NavigationMenu';
import { useAppPreferences } from '@/app/providers/AppPreferencesProvider';
import { OfficialHeader } from '@/components/branding/OfficialHeader';
import { APP_VERSION, STORAGE_KEYS } from '@/core/config/app';
import { ORGANIZATION } from '@/core/config/organization';
import { useMediaQuery } from '@/core/hooks/useMediaQuery';
import { PwaNoticeBar } from '@/pwa/PwaProvider';
import { brand } from '@/theme/tokens';
import styles from './AppShell.module.css';

const { Sider, Content, Footer } = Layout;

function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEYS.sidebarCollapsed) === '1';
  } catch {
    return false;
  }
}

/** Application frame: official header, navigation, page content and footer. */
export function AppShell() {
  const { t } = useTranslation();
  const { direction } = useAppPreferences();
  const isDesktop = useMediaQuery('(min-width: 992px)');
  const [collapsed, setCollapsed] = useState<boolean>(readCollapsed);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.sidebarCollapsed, collapsed ? '1' : '0');
    } catch {
      // Ignore storage errors.
    }
  }, [collapsed]);

  const toggleNavigation = useCallback(() => {
    if (isDesktop) {
      setCollapsed((value) => !value);
    } else {
      setDrawerOpen((value) => !value);
    }
  }, [isDesktop]);

  return (
    <Layout className={styles.root}>
      <OfficialHeader
        variant="compact"
        toolbar={
          <AppToolbar
            onToggleNavigation={toggleNavigation}
            navigationExpanded={isDesktop ? !collapsed : drawerOpen}
          />
        }
      />

      <Layout className={styles.main}>
        {isDesktop ? (
          <Sider
            width={256}
            collapsedWidth={76}
            collapsed={collapsed}
            trigger={null}
            className={styles.sider}
          >
            <div className={styles.navScroll}>
              <NavigationMenu collapsed={collapsed} />
            </div>
          </Sider>
        ) : (
          <Drawer
            open={drawerOpen}
            onClose={() => setDrawerOpen(false)}
            placement={direction === 'rtl' ? 'right' : 'left'}
            width={280}
            title={ORGANIZATION.appShortName}
            styles={{ body: { padding: 0, background: brand.navy } }}
          >
            <NavigationMenu collapsed={false} onNavigate={() => setDrawerOpen(false)} />
          </Drawer>
        )}

        <Layout className={styles.contentLayout}>
          <Content className={styles.content}>
            <div className={styles.contentInner}>
              <PwaNoticeBar />
              <Outlet />
            </div>
          </Content>
          <Footer className={styles.footer}>
            <span>{t('app.footer')}</span>
            <span className={styles.footerMeta}>
              {t('app.version', { version: APP_VERSION })} · {t('app.localOnlyNotice')}
            </span>
          </Footer>
        </Layout>
      </Layout>
    </Layout>
  );
}
