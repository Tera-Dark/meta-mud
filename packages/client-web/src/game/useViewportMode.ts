import { useEffect, useState } from 'react';

export const DESKTOP_BREAKPOINT = 960;
export type LayoutPreference = 'auto' | 'desktop' | 'mobile';

const LAYOUT_PREF_KEY = 'meta-mud:layout-pref';

function readInitialWide(): boolean {
  if (
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function'
  ) {
    return false;
  }
  return window.matchMedia(`(min-width: ${DESKTOP_BREAKPOINT}px)`).matches;
}

/**
 * 监听当前浏览器视口是否达到电脑宽屏断点（>= 960px）；jsdom 下安全回退为 false。
 */
export function useHasWideViewport(): boolean {
  const [wide, setWide] = useState<boolean>(readInitialWide);

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return;
    }
    const mq = window.matchMedia(`(min-width: ${DESKTOP_BREAKPOINT}px)`);
    setWide(mq.matches);

    const onChange = (e: MediaQueryListEvent) => {
      setWide(e.matches);
    };
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  return wide;
}

/**
 * 解析最终界面形态：允许大屏玩家在「电脑横屏」与「手机竖屏预览」间自由切换。
 */
export function useIsDesktop(preference: LayoutPreference = 'auto'): boolean {
  const wide = useHasWideViewport();
  if (preference === 'desktop') return true;
  if (preference === 'mobile') return false;
  return wide;
}

export function loadLayoutPreference(): LayoutPreference {
  try {
    const raw = window.localStorage.getItem(LAYOUT_PREF_KEY);
    if (raw === 'desktop' || raw === 'mobile' || raw === 'auto') {
      return raw;
    }
  } catch {
    // 忽略受限存储异常
  }
  return 'auto';
}

export function saveLayoutPreference(pref: LayoutPreference): void {
  try {
    window.localStorage.setItem(LAYOUT_PREF_KEY, pref);
  } catch {
    // 忽略受限存储异常
  }
}
