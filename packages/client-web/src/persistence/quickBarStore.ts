import type { WorldBundle } from '@mud/engine-core';

export type QuickBarPosition = 'bottom' | 'rail' | 'hidden';
export type QuickButtonColor = 'ink' | 'accent' | 'jade' | 'gold';

export type QuickButtonAction =
  | {
      kind: 'builtin';
      target:
        | 'search'
        | 'look'
        | 'map'
        | 'quests'
        | 'clues'
        | 'scripts'
        | 'docs'
        | 'skills';
    }
  | { kind: 'item'; itemId: string }
  | { kind: 'script'; scriptId: string }
  | { kind: 'command'; command: string };

export interface QuickButtonDef {
  id: string;
  label: string;
  shortLabel?: string;
  color: QuickButtonColor;
  pinned?: boolean;
  action: QuickButtonAction;
}

export interface QuickBarConfig {
  position: QuickBarPosition;
  collapsedMinimal?: boolean;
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

export function getShortDockLabel(btn: QuickButtonDef): string {
  if (btn.shortLabel && btn.shortLabel.trim().length > 0) {
    return btn.shortLabel.trim().slice(0, 2);
  }
  return btn.label.trim().slice(0, 2) || '令';
}

export function getDefaultQuickBarConfig(bundle: WorldBundle): QuickBarConfig {
  const buttons: QuickButtonDef[] = [
    {
      id: 'qb-default-map',
      label: '全图',
      shortLabel: '全图',
      color: 'gold',
      pinned: true,
      action: { kind: 'builtin', target: 'map' },
    },
    {
      id: 'qb-default-search',
      label: '搜寻',
      shortLabel: '搜寻',
      color: 'accent',
      pinned: true,
      action: { kind: 'builtin', target: 'search' },
    },
  ];

  const usableItem = pickDefaultUsableItem(bundle);
  if (usableItem) {
    buttons.push({
      id: `qb-default-item-${usableItem.id}`,
      label: usableItem.name,
      shortLabel: usableItem.name.slice(0, 2),
      color: 'jade',
      pinned: true,
      action: { kind: 'item', itemId: usableItem.id },
    });
  }

  buttons.push(
    {
      id: 'qb-default-look',
      label: '环顾',
      shortLabel: '环顾',
      color: 'ink',
      pinned: true,
      action: { kind: 'builtin', target: 'look' },
    },
    {
      id: 'qb-default-scripts',
      label: '脚本',
      shortLabel: '脚本',
      color: 'ink',
      pinned: true,
      action: { kind: 'builtin', target: 'scripts' },
    },
    {
      id: 'qb-default-docs',
      label: '指令手册',
      shortLabel: '手册',
      color: 'gold',
      pinned: false,
      action: { kind: 'builtin', target: 'docs' },
    },
    {
      id: 'qb-default-skills',
      label: bundle.manifest.terms?.skills ?? '武学',
      shortLabel: (bundle.manifest.terms?.skills ?? '武学').slice(0, 2),
      color: 'accent',
      pinned: false,
      action: { kind: 'builtin', target: 'skills' },
    },
    {
      id: 'qb-default-quests',
      label: bundle.manifest.terms?.quests ?? '任务',
      shortLabel: (bundle.manifest.terms?.quests ?? '任务').slice(0, 2),
      color: 'ink',
      pinned: false,
      action: { kind: 'builtin', target: 'quests' },
    },
    {
      id: 'qb-default-clues',
      label: bundle.manifest.terms?.clues ?? '线索',
      shortLabel: (bundle.manifest.terms?.clues ?? '线索').slice(0, 2),
      color: 'ink',
      pinned: false,
      action: { kind: 'builtin', target: 'clues' },
    },
  );

  return {
    position: 'rail',
    collapsedMinimal: false,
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
      obj.target === 'scripts' ||
      obj.target === 'docs' ||
      obj.target === 'skills'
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

/**
 * 在拖拽或移动按钮时按精选分区与顺序重新排布按钮数组（精选按钮始终排在前方以保持索引稳定）。
 */
export function reorderQuickButtons(
  buttons: readonly QuickButtonDef[],
  draggedId: string,
  opts: {
    targetId?: string;
    targetPinned: boolean;
    insertAfter?: boolean;
  },
): QuickButtonDef[] {
  const dragged = buttons.find((b) => b.id === draggedId);
  if (!dragged) return buttons.slice();

  const updatedDragged: QuickButtonDef = {
    ...dragged,
    pinned: opts.targetPinned,
  };

  const remaining = buttons.filter((b) => b.id !== draggedId);
  const pinnedList = remaining.filter((b) => b.pinned !== false);
  const unpinnedList = remaining.filter((b) => b.pinned === false);
  const targetList = opts.targetPinned ? pinnedList : unpinnedList;

  if (opts.targetId && opts.targetId !== draggedId) {
    const idx = targetList.findIndex((b) => b.id === opts.targetId);
    if (idx !== -1) {
      const insertAt = opts.insertAfter ? idx + 1 : idx;
      targetList.splice(insertAt, 0, updatedDragged);
      return [...pinnedList, ...unpinnedList];
    }
  }

  targetList.push(updatedDragged);
  return [...pinnedList, ...unpinnedList];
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
        : 'rail';
    if (!Array.isArray(obj.buttons)) {
      return fallback;
    }
    const rawValid = obj.buttons.filter(isValidButton);
    const hasExplicitPinned = rawValid.some(
      (b) => typeof b.pinned === 'boolean',
    );
    const buttons: QuickButtonDef[] = rawValid.map((b, idx) => ({
      ...b,
      pinned: hasExplicitPinned ? b.pinned !== false : idx < 5,
    }));

    // 若旧版本配置缺少「指令手册」，自动补入「更多」分组以便玩家随时查阅
    if (
      !buttons.some(
        (b) => b.action.kind === 'builtin' && b.action.target === 'docs',
      )
    ) {
      buttons.push({
        id: 'qb-default-docs',
        label: '指令手册',
        shortLabel: '手册',
        color: 'gold',
        pinned: false,
        action: { kind: 'builtin', target: 'docs' },
      });
    }

    return {
      position,
      collapsedMinimal: obj.collapsedMinimal === true,
      buttons,
    };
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
    // 忽略本地存储空间受限等异常
  }
}

export function resetQuickBarConfig(bundle: WorldBundle): QuickBarConfig {
  const def = getDefaultQuickBarConfig(bundle);
  saveQuickBarConfig(bundle.manifest.id, def);
  return def;
}
