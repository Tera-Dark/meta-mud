export interface ScriptPreset {
  id: string;
  name: string;
  commands: string;
  builtin?: boolean;
}

const STORAGE_PREFIX = 'mud:scripts:';

export function getBuiltinScripts(worldId: string): ScriptPreset[] {
  const base: ScriptPreset[] = [
    {
      id: 'builtin-look-search',
      name: '环顾与搜寻',
      commands: '看\n搜寻',
      builtin: true,
    },
  ];

  if (worldId === 'sample-town') {
    base.push({
      id: 'builtin-inn-gear',
      name: '客栈取装备与火折',
      commands: '北\n拿 木剑\n装 木剑\n拿 火折子\n南',
      builtin: true,
    });
  }

  return base;
}

export function loadCustomScripts(worldId: string): ScriptPreset[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${worldId}`);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      (item): item is ScriptPreset =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as ScriptPreset).id === 'string' &&
        typeof (item as ScriptPreset).name === 'string' &&
        typeof (item as ScriptPreset).commands === 'string',
    );
  } catch {
    return [];
  }
}

export function saveCustomScripts(
  worldId: string,
  scripts: readonly ScriptPreset[],
): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    const customOnly = scripts
      .filter((s) => !s.builtin)
      .map((s) => ({ id: s.id, name: s.name, commands: s.commands }));
    window.localStorage.setItem(
      `${STORAGE_PREFIX}${worldId}`,
      JSON.stringify(customOnly),
    );
  } catch {
    // 忽略隐私模式或配额异常
  }
}
