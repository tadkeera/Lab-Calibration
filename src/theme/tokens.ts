/**
 * Design tokens.
 *
 * The palette is derived from the official letterhead: the near-black navy of the
 * top band, the muted teal of the rule and the gold of the emblem wreath.
 */
export const brand = {
  navy: '#0e1424',
  navyRaised: '#17213a',
  navyBorder: '#222d49',
  teal: '#3e7c78',
  tealStrong: '#2f6f6b',
  tealSoft: '#e4efee',
  gold: '#c9a227',
  goldSoft: '#f6efd8',
  paper: '#ffffff',
  ink: '#131c2e',
  inkMuted: '#5a667d',
  line: '#dfe4ec',
  canvas: '#f3f5f9',
} as const;

export const fonts = {
  latin: "'IBM Plex Sans', 'Segoe UI', Tahoma, sans-serif",
  arabic: "'IBM Plex Sans Arabic', 'IBM Plex Sans', 'Segoe UI', Tahoma, sans-serif",
  kufi: "'Noto Kufi Arabic', 'IBM Plex Sans Arabic', 'Segoe UI', Tahoma, sans-serif",
  mono: "'IBM Plex Mono', 'SFMono-Regular', Consolas, monospace",
} as const;

/** Semantic colours for decisions and approval states (never colour-only). */
export const tones = {
  success: {
    fg: '#1f6f3d',
    bg: '#e7f4ec',
    border: '#b9dcc6',
    darkFg: '#7fd19b',
    darkBg: '#12301f',
  },
  danger: { fg: '#b3261e', bg: '#fdecea', border: '#f3c1bc', darkFg: '#ff9c94', darkBg: '#3a1512' },
  warning: {
    fg: '#8a5a00',
    bg: '#fff4dd',
    border: '#f0d59a',
    darkFg: '#f2c063',
    darkBg: '#3a2a0c',
  },
  neutral: {
    fg: '#55607a',
    bg: '#eef1f6',
    border: '#d7dde8',
    darkFg: '#aab4c8',
    darkBg: '#1d2638',
  },
  info: { fg: '#24587a', bg: '#e6f1f8', border: '#bcd6e8', darkFg: '#8fc7ea', darkBg: '#10283a' },
} as const;

export type Tone = keyof typeof tones;
