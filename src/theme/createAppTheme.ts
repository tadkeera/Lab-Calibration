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
        // A lighter red: the derived colour is used as text on the dark surfaces (4.8:1).
        colorError: '#ff6b66',
        colorLink: '#7cc4bd',
        colorBgLayout: '#0a0f1a',
        colorBgContainer: '#121a2b',
        colorBgElevated: '#18223a',
        colorBorder: '#26324d',
        colorBorderSecondary: '#1d2740',
        colorTextBase: '#e6ebf5',
        // Secondary text is information, not decoration: keep it at AA contrast.
        colorTextDescription: '#aab4c8',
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
        Descriptions: { labelColor: '#aab4c8' },
        // The accents of the dark theme are bright, so what is placed on them is dark.
        Button: {
          primaryColor: '#0a0f1a',
          dangerColor: '#0a0f1a',
          colorPrimaryActive: '#5fb3ac',
          colorErrorActive: '#ff6b66',
        },
        Steps: { colorTextLightSolid: '#0a0f1a' },
        DatePicker: { colorTextLightSolid: '#0a0f1a' },
        Pagination: { colorTextLightSolid: '#0a0f1a' },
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
      // A darker amber: warning text has to reach 4.5:1 on white (5.9:1).
      colorWarning: '#8a5a00',
      colorError: '#c62828',
      colorLink: brand.tealStrong,
      colorBgLayout: brand.canvas,
      colorBgContainer: brand.paper,
      colorBorder: brand.line,
      colorBorderSecondary: '#e8ecf2',
      colorTextBase: brand.ink,
      // Secondary text is information, not decoration: keep it at AA contrast.
      colorTextDescription: brand.inkMuted,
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
      Descriptions: { labelColor: brand.inkMuted },
      Table: { headerBg: '#f6f8fb', headerColor: '#3b475c', rowHoverBg: '#f8fafc' },
    },
  };
}
