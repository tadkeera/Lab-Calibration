import {
  Avatar,
  Button,
  Dropdown,
  Popover,
  Segmented,
  Space,
  Tag,
  Typography,
  type MenuProps,
} from 'antd';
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
import { StatusTag } from '@/components/status/StatusTag';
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
      {/* The name comes from the content so that it always contains the visible text. */}
      <button type="button" className={styles.profileButton}>
        <span className="visually-hidden">{t('app.activeProfile')}</span>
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

const { Text } = Typography;

/**
 * Connection, storage and synchronization state.
 *
 * The application has no server in this version: "sync status" therefore always
 * reports local storage only. It never claims that data are synchronized.
 */
function StatusDetails() {
  const { t } = useTranslation();
  const online = useOnlineStatus();
  return (
    <Space direction="vertical" size={6} style={{ maxWidth: 340 }}>
      <div>
        <Text type="secondary">{t('status.connection')}: </Text>
        <StatusTag
          tone={online ? 'success' : 'warning'}
          label={online ? t('status.online') : t('status.offline')}
        />
      </div>
      <div>
        <Text type="secondary">{t('status.storage')}: </Text>
        <Tag>{t('status.dataSavedLocally')}</Tag>
      </div>
      <div>
        <Text type="secondary">{t('status.sync')}: </Text>
        <Tag>{t('status.syncValue')}</Tag>
      </div>
      <Text type="secondary">{t('status.syncHint')}</Text>
    </Space>
  );
}

export interface AppToolbarProps {
  onToggleNavigation: () => void;
  /** Whether the primary navigation is currently shown. */
  navigationExpanded: boolean;
}

/** Application controls rendered inside the navy band of the official header. */
export function AppToolbar({ onToggleNavigation, navigationExpanded }: AppToolbarProps) {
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
          aria-expanded={navigationExpanded}
        />
        <div className={styles.identity}>
          <span className={styles.appName}>{ORGANIZATION.appName}</span>
          <span className={styles.moduleChip}>{ORGANIZATION.primaryModule}</span>
        </div>
      </div>

      <div className={styles.end}>
        <Popover content={<StatusDetails />} trigger={['hover', 'click']} placement="bottomRight">
          <span
            className={styles.connectivity}
            data-online={online}
            data-testid="connectivity"
            tabIndex={0}
            role="status"
          >
            <span className={styles.dot} aria-hidden="true" />
            <span>{online ? t('status.online') : t('status.offline')}</span>
            <span className={styles.connectivityExtra}>
              <span className={styles.divider}>·</span>
              {t('status.dataSavedLocally')}
              <span className={styles.divider}>·</span>
              {t('status.sync')}: {t('status.syncValueShort')}
            </span>
          </span>
        </Popover>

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
