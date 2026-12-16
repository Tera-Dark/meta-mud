import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './theme/tokens.css';
import './theme/global.css';
import { applyTheme } from './theme/applyTheme';
import { App } from './App';

function loadWebFonts() {
  void Promise.all([
    import('lxgw-wenkai-webfont/lxgwwenkai-regular.css'),
    import('lxgw-wenkai-webfont/lxgwwenkai-bold.css'),
    import('@fontsource/noto-serif-sc/400.css'),
    import('@fontsource/noto-serif-sc/700.css'),
  ]).catch(() => {
    // 字体包按需异步加载失败时静默降级为系统衬线字体
  });
}

applyTheme();

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('未找到 #root 挂载节点');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

loadWebFonts();
