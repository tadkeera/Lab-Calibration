import { Menu, type MenuProps } from 'antd';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { NAV_GROUPS, isPlanned } from '@/app/navigation';
import styles from './NavigationMenu.module.css';

export interface NavigationMenuProps {
  collapsed: boolean;
  onNavigate?: () => void;
}

/** Primary navigation. Planned modules are labelled with their delivery stage. */
export function NavigationMenu({ collapsed, onNavigate }: NavigationMenuProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();

  const items: MenuProps['items'] = NAV_GROUPS.map((group) => ({
    key: group.key,
    type: 'group',
    label: collapsed ? null : t(group.labelKey),
    children: group.items.map((item) => ({
      key: item.path,
      icon: item.icon,
      label: (
        <span className={styles.label}>
          <span className={styles.text}>{t(item.labelKey)}</span>
          {isPlanned(item) ? (
            <span className={styles.stagePill}>{t('nav.stage', { stage: item.stage })}</span>
          ) : null}
        </span>
      ),
      title: collapsed ? t(item.labelKey) : undefined,
    })),
  }));

  const handleClick: MenuProps['onClick'] = ({ key }) => {
    navigate(key);
    onNavigate?.();
  };

  return (
    <nav className={styles.nav} aria-label={t('nav.primary')}>
      <Menu
        theme="dark"
        mode="inline"
        selectedKeys={[location.pathname]}
        items={items}
        onClick={handleClick}
      />
    </nav>
  );
}
