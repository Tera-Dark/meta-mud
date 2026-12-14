export type SystemPageId =
  | 'scene'
  | 'character'
  | 'skills'
  | 'inventory'
  | 'quests'
  | 'clues'
  | 'system';

export interface SystemPageDef {
  id: SystemPageId;
  defaultLabel: string;
  termKey: string;
}

/**
 * 独立系统页面注册表（底栏 7 个核心页签；区域全图由侧边栏「全图」随时弹出）。
 */
export const SYSTEM_PAGES: readonly SystemPageDef[] = [
  { id: 'scene', defaultLabel: '场景', termKey: 'scene' },
  { id: 'character', defaultLabel: '人物', termKey: 'character' },
  { id: 'skills', defaultLabel: '武学', termKey: 'skills' },
  { id: 'inventory', defaultLabel: '行囊', termKey: 'inventory' },
  { id: 'quests', defaultLabel: '任务', termKey: 'quests' },
  { id: 'clues', defaultLabel: '线索', termKey: 'clues' },
  { id: 'system', defaultLabel: '系统', termKey: 'system' },
];

export interface ResolvedSystemPage {
  id: SystemPageId;
  label: string;
}

export function resolveSystemPages(
  terms?: Record<string, string>,
): ResolvedSystemPage[] {
  return SYSTEM_PAGES.map((page) => ({
    id: page.id,
    label: terms?.[page.termKey] ?? page.defaultLabel,
  }));
}
