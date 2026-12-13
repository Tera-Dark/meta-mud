import type { ThemeDef } from '@mud/engine-core';

export const DEFAULT_THEME_TOKENS = {
  paper: '#f3ecdc',
  paperDeep: '#e6d9bc',
  ink: '#2b2622',
  inkLight: '#6b6157',
  accent: '#a8322d',
  gold: '#9c7a3c',
  line: 'rgba(43,38,34,.22)',
  fontBody: '"LXGW WenKai", "Noto Serif SC", serif',
  fontTitle: '"Noto Serif SC", serif',
} as const;

/**
 * 将世界包主题配置应用到根节点 CSS 变量；未配置项恢复默认武侠主题。
 */
export function applyTheme(
  theme?: ThemeDef,
  root: HTMLElement = document.documentElement,
): void {
  const colors = theme?.colors;
  const fonts = theme?.fonts;

  root.style.setProperty('--paper', colors?.paper ?? DEFAULT_THEME_TOKENS.paper);
  root.style.setProperty(
    '--paper-deep',
    colors?.paperDeep ?? DEFAULT_THEME_TOKENS.paperDeep,
  );
  root.style.setProperty('--ink', colors?.ink ?? DEFAULT_THEME_TOKENS.ink);
  root.style.setProperty(
    '--ink-light',
    colors?.inkLight ?? DEFAULT_THEME_TOKENS.inkLight,
  );
  root.style.setProperty('--accent', colors?.accent ?? DEFAULT_THEME_TOKENS.accent);
  root.style.setProperty('--gold', colors?.gold ?? DEFAULT_THEME_TOKENS.gold);
  root.style.setProperty('--line', colors?.line ?? DEFAULT_THEME_TOKENS.line);
  root.style.setProperty('--font-body', fonts?.body ?? DEFAULT_THEME_TOKENS.fontBody);
  root.style.setProperty(
    '--font-title',
    fonts?.title ?? DEFAULT_THEME_TOKENS.fontTitle,
  );
}
