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

export interface ThemeTokenSpecItem {
  cssVar: string;
  yamlPath: string;
  defaultValue: string;
  description: string;
}

/**
 * 供元MUD世界包 `world.yaml -> theme` 覆写的标准设计令牌说明。
 * L0–L5 表面层级与水墨滚动条变量均由这些基础令牌通过 `color-mix()` 自动派生。
 */
export const THEME_TOKEN_SPEC: readonly ThemeTokenSpecItem[] = [
  { cssVar: '--paper', yamlPath: 'theme.colors.paper', defaultValue: DEFAULT_THEME_TOKENS.paper, description: '主宣纸/基础画布底色' },
  { cssVar: '--paper-deep', yamlPath: 'theme.colors.paperDeep', defaultValue: DEFAULT_THEME_TOKENS.paperDeep, description: '凹陷槽位与次级压边底色' },
  { cssVar: '--ink', yamlPath: 'theme.colors.ink', defaultValue: DEFAULT_THEME_TOKENS.ink, description: '正文主墨色' },
  { cssVar: '--ink-light', yamlPath: 'theme.colors.inkLight', defaultValue: DEFAULT_THEME_TOKENS.inkLight, description: '次要注释、方位与时间墨色' },
  { cssVar: '--accent', yamlPath: 'theme.colors.accent', defaultValue: DEFAULT_THEME_TOKENS.accent, description: '印章/主动作强调色（默认朱砂红）' },
  { cssVar: '--gold', yamlPath: 'theme.colors.gold', defaultValue: DEFAULT_THEME_TOKENS.gold, description: '警戒/精力/稀有度点缀色（默认古铜金）' },
  { cssVar: '--line', yamlPath: 'theme.colors.line', defaultValue: DEFAULT_THEME_TOKENS.line, description: '半透明细线描边色' },
  { cssVar: '--font-body', yamlPath: 'theme.fonts.body', defaultValue: DEFAULT_THEME_TOKENS.fontBody, description: '叙事正文与属性字体栈' },
  { cssVar: '--font-title', yamlPath: 'theme.fonts.title', defaultValue: DEFAULT_THEME_TOKENS.fontTitle, description: '标题与印章衬线字体栈' },
];

/**
 * 判断颜色字符串是否为深色底（相对亮度 < 0.35）。
 */
export function isDarkColor(color: string): boolean {
  const c = color.trim();
  let r: number;
  let g: number;
  let b: number;

  const shortHex = /^#([0-9a-f]{3})$/i.exec(c);
  const fullHex = /^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/i.exec(c);
  const rgbMatch = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(c);

  if (shortHex) {
    const h = shortHex[1]!;
    r = parseInt(h[0]! + h[0]!, 16);
    g = parseInt(h[1]! + h[1]!, 16);
    b = parseInt(h[2]! + h[2]!, 16);
  } else if (fullHex) {
    const h = fullHex[1]!;
    r = parseInt(h.slice(0, 2), 16);
    g = parseInt(h.slice(2, 4), 16);
    b = parseInt(h.slice(4, 6), 16);
  } else if (rgbMatch) {
    r = Number(rgbMatch[1]);
    g = Number(rgbMatch[2]);
    b = Number(rgbMatch[3]);
  } else {
    return false;
  }

  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.35;
}

/**
 * 将世界包主题配置应用到根节点 CSS 变量；未配置项恢复默认武侠主题。
 */
export function applyTheme(
  theme?: ThemeDef,
  root: HTMLElement = document.documentElement,
): void {
  const colors = theme?.colors;
  const fonts = theme?.fonts;
  const paper = colors?.paper ?? DEFAULT_THEME_TOKENS.paper;

  root.dataset.themeMode = isDarkColor(paper) ? 'dark' : 'light';
  root.style.setProperty('--paper', paper);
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
