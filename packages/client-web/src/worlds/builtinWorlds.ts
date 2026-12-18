import {
  compileWorld,
  type CompileResult,
  type WorldFiles,
} from '@mud/content-schema';

export interface BuiltinWorld {
  folder: string;
  result: CompileResult;
}

const rawWorldFiles = import.meta.glob<string>(
  '../../../../worlds/*/**/*.{yaml,yml,ink}',
  {
    query: '?raw',
    import: 'default',
    eager: true,
  },
);

const WORLD_FILE_PATTERN = /(?:^|\/)worlds\/([^/]+)\/(.+)$/;

/**
 * 扫描并编译仓库内置 `worlds/` 目录下的所有世界包。
 */
export function loadBuiltinWorlds(): BuiltinWorld[] {
  const grouped = new Map<string, WorldFiles>();

  for (const [rawPath, content] of Object.entries(rawWorldFiles)) {
    const normalizedPath = rawPath.replace(/\\/g, '/');
    const match = WORLD_FILE_PATTERN.exec(normalizedPath);
    if (!match) {
      continue;
    }

    const folder = match[1]!;
    if (folder.startsWith('_')) {
      continue;
    }
    const relPath = match[2]!;
    let files = grouped.get(folder);
    if (!files) {
      files = {};
      grouped.set(folder, files);
    }
    files[relPath] = content;
  }

  return [...grouped.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([folder, files]) => ({
      folder,
      result: compileWorld(files),
    }));
}
