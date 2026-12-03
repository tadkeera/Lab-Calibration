import { Avatar, Button, Dropdown, Segmented, Tooltip, type MenuProps } from 'antd';
import {
  CheckOutlined,
  DesktopOutlined,
  MenuOutlined,
  MoonOutlined,
  SettingOutlined,
  SunOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useAppPreferences } from '@/app/providers/AppPreferencesProvider';
import { useLocalUser } from '@/app/providers/LocalUserProvider';
import type { Language, ThemeMode } from '@/core/config/app';
import { ORGANIZATION } from '@/core/config/organization';
import { useOnlineStatus } from '@/core/hooks/useOnlineStatus';
import { useLanguage } from '@/core/i18n/useLanguage';
import { pickText } from '@/domain/shared/localized';
import type { User } from '@/domain/identity/types';
import styles from './AppToolbar.module.css';

function initialsOf(user: User | null): string {
  if (!user) return '?';
  const words = user.name.en
    .replace(/\(.*?\)/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return words
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('');
}

function ProfileMenu() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const lang = useLanguage();
  const { users, activeUser, switchUser } = useLocalUser();

  const items: MenuProps['items'] = [
    {
      key: 'profiles',
      type: 'group',
      label: t('app.switchProfile'),
      children: users
        .filter((user) => user.active)
        .map((user) => ({
          key: user.id,
          icon: user.id === activeUser?.id ? <CheckOutlined /> : <UserOutlined />,
          label: (
            <span className={styles.profileItem}>
              <span className={styles.profileItemName}>{pickText(user.name, lang)}</span>
              <span className={styles.profileItemRole}>{t(`roles.${user.roleId}`)}</span>
            </span>
          ),
        })),
    },
    { type: 'divider' },
    { key: 'settings', icon: <SettingOutlined />, label: t('nav.settings') },
  ];

  const handleClick: MenuProps['onClick'] = ({ key }) => {
    if (key === 'settings') {
      navigate('/settings');
      return;
    }
    void switchUser(key);
  };

  return (
    <Dropdown menu={{ items, onClick: handleClick }} trigger={['click']} placement="bottomRight">
      <button type="button" className={styles.profileButton} aria-label={t('app.activeProfile')}>
        <Avatar size={30} className={styles.avatar}>
          {initialsOf(activeUser)}
        </Avatar>
        {activeUser ? (
          <span className={styles.profileText}>
            <span className={styles.profileName}>{pickText(activeUser.name, lang)}</span>
            <span className={styles.profileRole}>{t(`roles.${activeUser.roleId}`)}</span>
          </span>
        ) : null}
      </button>
    </Dropdown>
  );
}

export interface AppToolbarProps {
  onToggleNavigation: () => void;
}

/** Application controls rendered inside the navy band of the official header. */
export function AppToolbar({ onToggleNavigation }: AppToolbarProps) {
  const { t } = useTranslation();
  const { language, setLanguage, themeMode, setThemeMode } = useAppPreferences();
  const online = useOnlineStatus();

  return (
    <div className={styles.toolbar}>
      <div className={styles.start}>
        <Button
          type="text"
          className={styles.iconButton}
          icon={<MenuOutlined />}
          onClick={onToggleNavigation}
          aria-label={t('app.toggleNavigation')}
        />
        <div className={styles.identity}>
          <span className={styles.appName}>{ORGANIZATION.appName}</span>
          <span className={styles.moduleChip}>{ORGANIZATION.primaryModule}</span>
        </div>
      </div>

      <div className={styles.end}>
        <Tooltip title={t('app.connectivityHint')}>
          <span className={styles.connectivity} data-online={online} data-testid="connectivity">
            <span className={styles.dot} aria-hidden="true" />
            <span>{online ? t('common.online') : t('common.offline')}</span>
            <span className={styles.connectivityExtra}>
              <span className={styles.divider}>·</span>
              {t('common.dataSavedLocally')}
            </span>
          </span>
        </Tooltip>

        <Segmented
          className={styles.switcher}
          size="small"
          value={language}
          onChange={(value) => setLanguage(value as Language)}
          options={[
            { label: 'EN', value: 'en' },
            { label: 'عربي', value: 'ar' },
          ]}
          aria-label={t('common.language')}
        />

        <Segmented
          className={styles.switcher}
          size="small"
          value={themeMode}
          onChange={(value) => setThemeMode(value as ThemeMode)}
          options={[
            { value: 'light', icon: <SunOutlined />, title: t('common.light') },
            { value: 'dark', icon: <MoonOutlined />, title: t('common.dark') },
            { value: 'system', icon: <DesktopOutlined />, title: t('common.systemTheme') },
          ]}
          aria-label={t('common.theme')}
        />

        <ProfileMenu />
      </div>
    </div>
  );
}
