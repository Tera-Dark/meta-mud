export type SystemPageId =
  | 'scene'
  | 'map'
  | 'character'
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
 * 独立系统页面注册表：后续新增战斗、武学、任务、门派等系统页只需在此追加定义。
 */
export const SYSTEM_PAGES: readonly SystemPageDef[] = [
  { id: 'scene', defaultLabel: '场景', termKey: 'scene' },
  { id: 'map', defaultLabel: '地图', termKey: 'map' },
  { id: 'character', defaultLabel: '人物', termKey: 'character' },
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
