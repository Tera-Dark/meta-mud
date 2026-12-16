import { applyTheme, isDarkColor } from '../src/theme/applyTheme';

describe('applyTheme', () => {
  test('仅覆盖部分颜色时其余 CSS 变量恢复默认武侠主题值', () => {
    const el = document.createElement('div');

    applyTheme({ colors: { paper: '#000' } }, el);

    expect(el.dataset.themeMode).toBe('dark');
    expect(el.style.getPropertyValue('--paper')).toBe('#000');
    expect(el.style.getPropertyValue('--ink')).toBe('#2b2622');
    expect(el.style.getPropertyValue('--paper-deep')).toBe('#e6d9bc');
    expect(el.style.getPropertyValue('--ink-light')).toBe('#6b6157');
    expect(el.style.getPropertyValue('--accent')).toBe('#a8322d');
    expect(el.style.getPropertyValue('--gold')).toBe('#9c7a3c');
    expect(el.style.getPropertyValue('--line')).toBe('rgba(43,38,34,.22)');
    expect(el.style.getPropertyValue('--font-body')).toBe(
      '"LXGW WenKai", "Noto Serif SC", serif',
    );
    expect(el.style.getPropertyValue('--font-title')).toBe(
      '"Noto Serif SC", serif',
    );
  });

  test('重新应用未指定主题时恢复先前被覆盖的变量为默认值', () => {
    const el = document.createElement('div');

    applyTheme(
      {
        colors: {
          paper: '#111111',
          paperDeep: '#222222',
          ink: '#eeeeee',
          inkLight: '#cccccc',
          accent: '#ff0000',
          gold: '#ffcc00',
          line: 'rgba(255,255,255,.3)',
        },
        fonts: {
          body: 'serif',
          title: 'sans-serif',
        },
      },
      el,
    );

    expect(el.style.getPropertyValue('--paper')).toBe('#111111');
    expect(el.style.getPropertyValue('--font-title')).toBe('sans-serif');

    applyTheme(undefined, el);

    expect(el.dataset.themeMode).toBe('light');
    expect(el.style.getPropertyValue('--paper')).toBe('#f3ecdc');
    expect(el.style.getPropertyValue('--paper-deep')).toBe('#e6d9bc');
    expect(el.style.getPropertyValue('--ink')).toBe('#2b2622');
    expect(el.style.getPropertyValue('--ink-light')).toBe('#6b6157');
    expect(el.style.getPropertyValue('--accent')).toBe('#a8322d');
    expect(el.style.getPropertyValue('--gold')).toBe('#9c7a3c');
    expect(el.style.getPropertyValue('--line')).toBe('rgba(43,38,34,.22)');
    expect(el.style.getPropertyValue('--font-body')).toBe(
      '"LXGW WenKai", "Noto Serif SC", serif',
    );
    expect(el.style.getPropertyValue('--font-title')).toBe(
      '"Noto Serif SC", serif',
    );
  });

  test('isDarkColor 准确区分浅色宣纸与暗夜赛博底色', () => {
    expect(isDarkColor('#f3ecdc')).toBe(false);
    expect(isDarkColor('#0d121a')).toBe(true);
    expect(isDarkColor('rgb(18, 24, 32)')).toBe(true);
    expect(isDarkColor('rgb(248, 244, 232)')).toBe(false);
  });
});
