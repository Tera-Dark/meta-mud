import {
  type WorldFiles,
  parseYamlText,
  stringifyYamlData,
} from '@mud/content-schema';
import { DIR_OFFSETS, isCompassDir } from '@mud/engine-core';

export const STUDIO_THEME_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  colors: {
    paper: string;
    paperDeep: string;
    ink: string;
    inkLight: string;
    accent: string;
    gold: string;
    line: string;
  };
}> = [
  {
    id: 'wuxia',
    label: '武侠宣纸',
    colors: {
      paper: '#f3ecdc',
      paperDeep: '#e6d9bc',
      ink: '#2b2622',
      inkLight: '#6b6157',
      accent: '#a8322d',
      gold: '#9c7a3c',
      line: 'rgba(43,38,34,.22)',
    },
  },
  {
    id: 'cyber',
    label: '赛博霓虹',
    colors: {
      paper: '#141923',
      paperDeep: '#0d1118',
      ink: '#e8eef9',
      inkLight: '#8e9eb8',
      accent: '#00c8ff',
      gold: '#f5b841',
      line: 'rgba(232,238,249,.2)',
    },
  },
  {
    id: 'fantasy',
    label: '奇幻羊皮',
    colors: {
      paper: '#f1e7d3',
      paperDeep: '#dfd0b2',
      ink: '#2d2116',
      inkLight: '#6e5c48',
      accent: '#7a2e2e',
      gold: '#b8860b',
      line: 'rgba(45,33,22,.24)',
    },
  },
  {
    id: 'underworld',
    label: '幽冥青墨',
    colors: {
      paper: '#171d1c',
      paperDeep: '#0f1413',
      ink: '#dfece7',
      inkLight: '#87a199',
      accent: '#2fb88c',
      gold: '#c7a456',
      line: 'rgba(223,236,231,.18)',
    },
  },
];

export const OPPOSITE_DIR: Record<string, string> = {
  北: '南',
  南: '北',
  东: '西',
  西: '东',
  东北: '西南',
  西南: '东北',
  西北: '东南',
  东南: '西北',
  上: '下',
  下: '上',
  入: '出',
  出: '入',
};

export function readYamlSafe<T extends Record<string, unknown>>(
  files: WorldFiles,
  filePath: string,
): T | null {
  const raw = files[filePath];
  if (!raw) return null;
  try {
    const parsed = parseYamlText<unknown>(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as T;
    }
  } catch {
    return null;
  }
  return null;
}

export function writeYamlFile(
  files: WorldFiles,
  filePath: string,
  data: unknown,
): WorldFiles {
  return {
    ...files,
    [filePath]: stringifyYamlData(data),
  };
}

export function getManifestFileKey(files: WorldFiles): string {
  return Object.hasOwn(files, 'world.yaml')
    ? 'world.yaml'
    : Object.hasOwn(files, 'world.yml')
      ? 'world.yml'
      : 'world.yaml';
}

export function listCategoryFiles(
  files: WorldFiles,
  folder: string,
): string[] {
  const prefix = `${folder}/`;
  return Object.keys(files)
    .filter(
      (k) => k.startsWith(prefix) && (k.endsWith('.yaml') || k.endsWith('.yml')),
    )
    .sort();
}

export interface LocatedRecord<T = Record<string, unknown>> {
  file: string;
  index: number;
  data: T;
}

export function collectArrayRecords<T = Record<string, unknown>>(
  files: WorldFiles,
  folder: string,
  arrayKey: string,
): LocatedRecord<T>[] {
  const result: LocatedRecord<T>[] = [];
  for (const file of listCategoryFiles(files, folder)) {
    const doc = readYamlSafe<Record<string, unknown>>(files, file);
    if (!doc) continue;
    const arr = doc[arrayKey];
    if (Array.isArray(arr)) {
      arr.forEach((entry, index) => {
        if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
          result.push({ file, index, data: entry as T });
        }
      });
    }
  }
  return result;
}

export function replaceArrayRecord(
  files: WorldFiles,
  file: string,
  arrayKey: string,
  index: number,
  nextValue: unknown,
): WorldFiles {
  const doc = readYamlSafe<Record<string, unknown>>(files, file) ?? {
    [arrayKey]: [],
  };
  const arr = Array.isArray(doc[arrayKey]) ? [...(doc[arrayKey] as unknown[])] : [];
  arr[index] = nextValue;
  return writeYamlFile(files, file, { ...doc, [arrayKey]: arr });
}

export function appendArrayRecord(
  files: WorldFiles,
  defaultFile: string,
  arrayKey: string,
  newValue: unknown,
  existingFolder?: string,
): WorldFiles {
  const candidates = existingFolder
    ? listCategoryFiles(files, existingFolder)
    : [];
  const targetFile = candidates[0] ?? defaultFile;
  const doc = readYamlSafe<Record<string, unknown>>(files, targetFile) ?? {
    [arrayKey]: [],
  };
  const arr = Array.isArray(doc[arrayKey]) ? [...(doc[arrayKey] as unknown[])] : [];
  arr.push(newValue);
  return writeYamlFile(files, targetFile, { ...doc, [arrayKey]: arr });
}

export function deleteArrayRecord(
  files: WorldFiles,
  file: string,
  arrayKey: string,
  index: number,
): WorldFiles {
  const doc = readYamlSafe<Record<string, unknown>>(files, file);
  if (!doc || !Array.isArray(doc[arrayKey])) return files;
  const arr = (doc[arrayKey] as unknown[]).filter((_, i) => i !== index);
  return writeYamlFile(files, file, { ...doc, [arrayKey]: arr });
}

/**
 * 从当前选中房间向指定方位创建一个相连新房间，并自动建立双向出口与合适平面坐标。
 */
export function createConnectedRoom(
  files: WorldFiles,
  sourceFile: string,
  sourceIndex: number,
  dir: string,
  newRoomName: string,
  newRoomId: string,
): WorldFiles {
  const doc = readYamlSafe<Record<string, unknown>>(files, sourceFile);
  if (!doc || !Array.isArray(doc.rooms)) return files;
  const rooms = [...(doc.rooms as Record<string, unknown>[])];
  const srcRoom = rooms[sourceIndex];
  if (!srcRoom || typeof srcRoom.id !== 'string') return files;

  const srcPos =
    srcRoom.pos &&
    typeof srcRoom.pos === 'object' &&
    typeof (srcRoom.pos as Record<string, unknown>).x === 'number' &&
    typeof (srcRoom.pos as Record<string, unknown>).y === 'number'
      ? (srcRoom.pos as { x: number; y: number })
      : { x: 0, y: 0 };

  const [dx, dy] = isCompassDir(dir)
    ? DIR_OFFSETS[dir]
    : dir === '上'
      ? [0, -1]
      : [0, 1];

  const occupied = new Set<string>();
  for (const r of rooms) {
    const pos = r.pos;
    if (
      pos &&
      typeof pos === 'object' &&
      typeof (pos as Record<string, unknown>).x === 'number' &&
      typeof (pos as Record<string, unknown>).y === 'number'
    ) {
      occupied.add(
        `${(pos as { x: number; y: number }).x},${(pos as { x: number; y: number }).y}`,
      );
    }
  }

  function findFreePos(): { x: number; y: number } {
    for (let step = 1; step <= 4; step++) {
      const cx = srcPos.x + dx * step;
      const cy = srcPos.y + dy * step;
      if (!occupied.has(`${cx},${cy}`)) {
        return { x: cx, y: cy };
      }
    }
    const baseX = srcPos.x + dx;
    const baseY = srcPos.y + dy;
    for (let radius = 1; radius <= 12; radius++) {
      for (let ox = -radius; ox <= radius; ox++) {
        for (let oy = -radius; oy <= radius; oy++) {
          if (Math.abs(ox) !== radius && Math.abs(oy) !== radius) continue;
          const cx = baseX + ox;
          const cy = baseY + oy;
          if (!occupied.has(`${cx},${cy}`)) {
            return { x: cx, y: cy };
          }
        }
      }
    }
    return { x: baseX, y: baseY };
  }

  const newPos = findFreePos();

  const srcExits = Array.isArray(srcRoom.exits)
    ? [...(srcRoom.exits as Record<string, unknown>[])]
    : [];
  const filteredSrcExits = srcExits.filter((e) => e.dir !== dir);
  filteredSrcExits.push({ dir, to: newRoomId });

  rooms[sourceIndex] = {
    ...srcRoom,
    exits: filteredSrcExits,
  };

  const backDir = OPPOSITE_DIR[dir] ?? '返回';
  rooms.push({
    id: newRoomId,
    name: newRoomName,
    pos: newPos,
    description: `${newRoomName}，由${String(srcRoom.name ?? srcRoom.id)}向${dir}延伸而来。`,
    exits: [{ dir: backDir, to: srcRoom.id }],
    items: [],
    npcs: [],
  });

  return writeYamlFile(files, sourceFile, { ...doc, rooms });
}
