import type { WorldBundle } from '@mud/engine-core';

export type QuickBarPosition = 'bottom' | 'rail' | 'hidden';
export type QuickButtonColor = 'ink' | 'accent' | 'jade' | 'gold';

export type QuickButtonAction =
  | {
      kind: 'builtin';
      target: 'search' | 'look' | 'map' | 'quests' | 'clues' | 'scripts';
    }
  | { kind: 'item'; itemId: string }
  | { kind: 'script'; scriptId: string }
  | { kind: 'command'; command: string };

export interface QuickButtonDef {
  id: string;
  label: string;
  color: QuickButtonColor;
  action: QuickButtonAction;
}

export interface QuickBarConfig {
  position: QuickBarPosition;
  buttons: QuickButtonDef[];
}

const STORAGE_PREFIX = 'mud:quickbar:';

function pickDefaultUsableItem(bundle: WorldBundle) {
  const startItems = bundle.manifest.start.items ?? [];
  for (const stack of startItems) {
    const def = bundle.items[stack.item];
    if (def && def.use && def.use.length > 0) {
      return def;
    }
  }
  return Object.values(bundle.items).find(
    (def) => def.use && def.use.length > 0,
  );
}

export function getDefaultQuickBarConfig(bundle: WorldBundle): QuickBarConfig {
  const buttons: QuickButtonDef[] = [
    {
      id: 'qb-default-search',
      label: '搜寻',
      color: 'accent',
      action: { kind: 'builtin', target: 'search' },
    },
  ];

  const usableItem = pickDefaultUsableItem(bundle);
  if (usableItem) {
    buttons.push({
      id: `qb-default-item-${usableItem.id}`,
      label: usableItem.name,
      color: 'jade',
      action: { kind: 'item', itemId: usableItem.id },
    });
  }

  buttons.push({
    id: 'qb-default-map',
    label: '全图',
    color: 'gold',
    action: { kind: 'builtin', target: 'map' },
  });

  return {
    position: 'bottom',
    buttons,
  };
}

function isValidAction(raw: unknown): raw is QuickButtonAction {
  if (typeof raw !== 'object' || raw === null) {
    return false;
  }
  const obj = raw as Record<string, unknown>;
  if (obj.kind === 'builtin') {
    return (
      obj.target === 'search' ||
      obj.target === 'look' ||
      obj.target === 'map' ||
      obj.target === 'quests' ||
      obj.target === 'clues' ||
      obj.target === 'scripts'
    );
  }
  if (obj.kind === 'item') {
    return typeof obj.itemId === 'string' && obj.itemId.length > 0;
  }
  if (obj.kind === 'script') {
    return typeof obj.scriptId === 'string' && obj.scriptId.length > 0;
  }
  if (obj.kind === 'command') {
    return typeof obj.command === 'string' && obj.command.length > 0;
  }
  return false;
}

function isValidButton(raw: unknown): raw is QuickButtonDef {
  if (typeof raw !== 'object' || raw === null) {
    return false;
  }
  const obj = raw as Record<string, unknown>;
  const validColor =
    obj.color === 'ink' ||
    obj.color === 'accent' ||
    obj.color === 'jade' ||
    obj.color === 'gold';
  return (
    typeof obj.id === 'string' &&
    obj.id.length > 0 &&
    typeof obj.label === 'string' &&
    obj.label.length > 0 &&
    validColor &&
    isValidAction(obj.action)
  );
}

export function loadQuickBarConfig(bundle: WorldBundle): QuickBarConfig {
  const fallback = getDefaultQuickBarConfig(bundle);
  if (typeof window === 'undefined' || !window.localStorage) {
    return fallback;
  }
  try {
    const raw = window.localStorage.getItem(
      `${STORAGE_PREFIX}${bundle.manifest.id}`,
    );
    if (!raw) {
      return fallback;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null) {
      return fallback;
    }
    const obj = parsed as Record<string, unknown>;
    const position =
      obj.position === 'bottom' ||
      obj.position === 'rail' ||
      obj.position === 'hidden'
        ? obj.position
        : 'bottom';
    if (!Array.isArray(obj.buttons)) {
      return fallback;
    }
    const buttons = obj.buttons.filter(isValidButton);
    return { position, buttons };
  } catch {
    return fallback;
  }
}

export function saveQuickBarConfig(
  worldId: string,
  config: QuickBarConfig,
): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(
      `${STORAGE_PREFIX}${worldId}`,
      JSON.stringify(config),
    );
  } catch {
    // 忽略隐私模式或配额异常
  }
}

export function resetQuickBarConfig(bundle: WorldBundle): QuickBarConfig {
  const def = getDefaultQuickBarConfig(bundle);
  saveQuickBarConfig(bundle.manifest.id, def);
  return def;
}
