/**
 * 拼接兼容 Vite `base: './'` 与 GitHub Pages 子路径的静态资源路径。
 */
export function resolveAssetUrl(relPath: string): string {
  if (/^(?:https?:|data:|blob:|\.?\/)/i.test(relPath)) {
    return relPath;
  }
  const base = import.meta.env.BASE_URL;
  const prefix =
    !base || base === '/'
      ? './'
      : base.endsWith('/')
        ? base
        : `${base}/`;
  return `${prefix}${relPath}`;
}
