import { theme, type ThemeConfig } from 'antd';
import { brand, fonts } from './tokens';

const fontFamily = `${fonts.latin.replace(/"/g, "'")}, ${fonts.arabic.replace(/"/g, "'")}`;

/**
 * Builds the Ant Design theme for the resolved mode.
 * Light and dark share the same structure so components never branch on the mode.
 */
export function createAppTheme(mode: 'light' | 'dark'): ThemeConfig {
  if (mode === 'dark') {
    return {
      algorithm: theme.darkAlgorithm,
      token: {
        colorPrimary: '#5fb3ac',
        colorInfo: '#5fb3ac',
        colorSuccess: '#66bb6a',
        colorWarning: '#e0a53a',
        colorError: '#ef5350',
        colorLink: '#7cc4bd',
        colorBgLayout: '#0a0f1a',
        colorBgContainer: '#121a2b',
        colorBgElevated: '#18223a',
        colorBorder: '#26324d',
        colorBorderSecondary: '#1d2740',
        colorTextBase: '#e6ebf5',
        borderRadius: 10,
        fontFamily,
        fontSize: 14,
        controlHeight: 38,
      },
      components: {
        Layout: {
          headerBg: '#070b14',
          siderBg: '#070b14',
          bodyBg: '#0a0f1a',
        },
        Menu: {
          darkItemBg: '#070b14',
          darkSubMenuItemBg: '#070b14',
          darkItemColor: 'rgba(230, 235, 245, 0.74)',
          darkItemHoverBg: 'rgba(255, 255, 255, 0.06)',
          darkItemSelectedBg: 'rgba(95, 179, 172, 0.2)',
          darkItemSelectedColor: '#ffffff',
          itemBorderRadius: 8,
          itemMarginInline: 8,
          itemHeight: 42,
        },
        Card: { borderRadiusLG: 14 },
        Table: { headerBg: '#162036', headerColor: '#b7c2d6', rowHoverBg: '#162036' },
        Drawer: { colorBgElevated: '#121a2b' },
        Modal: { contentBg: '#121a2b', headerBg: '#121a2b' },
      },
    };
  }

  return {
    algorithm: theme.defaultAlgorithm,
    token: {
      colorPrimary: brand.tealStrong,
      colorInfo: brand.tealStrong,
      colorSuccess: '#2e7d32',
      colorWarning: '#b7791f',
      colorError: '#c62828',
      colorLink: brand.tealStrong,
      colorBgLayout: brand.canvas,
      colorBgContainer: brand.paper,
      colorBorder: brand.line,
      colorBorderSecondary: '#e8ecf2',
      colorTextBase: brand.ink,
      borderRadius: 10,
      fontFamily,
      fontSize: 14,
      controlHeight: 38,
    },
    components: {
      Layout: {
        headerBg: brand.navy,
        siderBg: brand.navy,
        bodyBg: brand.canvas,
      },
      Menu: {
        darkItemBg: brand.navy,
        darkSubMenuItemBg: brand.navy,
        darkItemColor: 'rgba(255, 255, 255, 0.76)',
        darkItemHoverBg: 'rgba(255, 255, 255, 0.06)',
        darkItemSelectedBg: 'rgba(62, 124, 120, 0.42)',
        darkItemSelectedColor: '#ffffff',
        itemBorderRadius: 8,
        itemMarginInline: 8,
        itemHeight: 42,
      },
      Card: { borderRadiusLG: 14 },
      Table: { headerBg: '#f6f8fb', headerColor: '#3b475c', rowHoverBg: '#f8fafc' },
    },
  };
}
