import { useEffect } from 'react';
import type { SystemPageId } from '../systems/systemPages';

export interface DesktopHotkeysParams {
  enabled: boolean;
  availableExitDirs: readonly string[];
  inspectorPageIds: readonly SystemPageId[];
  onMove(dir: string): void;
  onSearch(): void;
  onLook(): void;
  onToggleMap(): void;
  onSelectPage(pageId: SystemPageId): void;
}

const KEY_TO_DIR: Record<string, string> = {
  arrowup: '北',
  w: '北',
  arrowdown: '南',
  s: '南',
  arrowleft: '西',
  a: '西',
  arrowright: '东',
  d: '东',
  q: '西北',
  e: '东北',
  z: '西南',
  c: '东南',
};

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') {
    return true;
  }
  if (target.isContentEditable) {
    return true;
  }
  return Boolean(target.closest('[contenteditable="true"]'));
}

/**
 * 电脑端横屏指挥台快捷键：WASD/方向键走图、F 搜寻、L 环顾、M 全图、1-6 秒切右栏系统页。
 * 当焦点位于输入控件内、或任意弹窗/对话/比斗开启时自动让位。
 */
export function useDesktopHotkeys({
  enabled,
  availableExitDirs,
  inspectorPageIds,
  onMove,
  onSearch,
  onLook,
  onToggleMap,
  onSelectPage,
}: DesktopHotkeysParams) {
  useEffect(() => {
    if (!enabled) {
      return;
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }
      if (isEditableTarget(e.target)) {
        return;
      }
      if (document.querySelector('[role="dialog"], .modal-overlay')) {
        return;
      }

      const key = e.key.toLowerCase();

      if (key in KEY_TO_DIR) {
        const dir = KEY_TO_DIR[key]!;
        if (availableExitDirs.includes(dir)) {
          e.preventDefault();
          onMove(dir);
        }
        return;
      }

      if (key === 'f') {
        e.preventDefault();
        onSearch();
        return;
      }

      if (key === 'l') {
        e.preventDefault();
        onLook();
        return;
      }

      if (key === 'm') {
        e.preventDefault();
        onToggleMap();
        return;
      }

      if (/^[1-9]$/.test(key)) {
        const index = Number(key) - 1;
        const pageId = inspectorPageIds[index];
        if (pageId) {
          e.preventDefault();
          onSelectPage(pageId);
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    enabled,
    availableExitDirs,
    inspectorPageIds,
    onMove,
    onSearch,
    onLook,
    onToggleMap,
    onSelectPage,
  ]);
}
