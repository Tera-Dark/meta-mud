import {
  type WorldFiles,
  parseYamlText,
  stringifyYamlData,
} from '@mud/content-schema';
import { del, get, keys, set } from 'idb-keyval';
import {
  createMinimalWorldFiles,
  getBuiltinFolderFiles,
} from '../worlds/templateSources';

export interface StoredWorldProject {
  projectId: string;
  updatedAt: number;
  files: WorldFiles;
}

export type ProjectPresetKind = 'template' | 'sample-town' | 'minimal';

const PROJECT_KEY_PREFIX = 'world-project:';

function getProjectStorageKey(projectId: string): string {
  return `${PROJECT_KEY_PREFIX}${projectId}`;
}

export function extractWorldMeta(files: WorldFiles): {
  worldId: string;
  worldName: string;
} {
  const raw = files['world.yaml'] ?? files['world.yml'];
  if (!raw) {
    return { worldId: 'custom-world', worldName: '未命名世界' };
  }
  try {
    const parsed = parseYamlText<Record<string, unknown>>(raw);
    const worldId =
      typeof parsed?.id === 'string' && parsed.id.trim()
        ? parsed.id.trim()
        : 'custom-world';
    const worldName =
      typeof parsed?.name === 'string' && parsed.name.trim()
        ? parsed.name.trim()
        : '未命名世界';
    return { worldId, worldName };
  } catch {
    return { worldId: 'custom-world', worldName: '未命名世界' };
  }
}

/**
 * 列出浏览器本地保存的全部自定义世界项目（按更新时间倒序）。
 */
export async function listCustomProjects(): Promise<StoredWorldProject[]> {
  const allKeys = await keys();
  const projectKeys = allKeys.filter(
    (k): k is string =>
      typeof k === 'string' && k.startsWith(PROJECT_KEY_PREFIX),
  );
  const loaded = await Promise.all(
    projectKeys.map((k) => get<StoredWorldProject>(k)),
  );
  return loaded
    .filter((item): item is StoredWorldProject =>
      Boolean(item && typeof item.projectId === 'string' && item.files),
    )
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

/**
 * 读取单个本地自定义世界项目。
 */
export async function readCustomProject(
  projectId: string,
): Promise<StoredWorldProject | undefined> {
  return get<StoredWorldProject>(getProjectStorageKey(projectId));
}

/**
 * 立即持久化保存自定义世界项目至 IndexedDB。
 */
export async function saveCustomProject(
  project: StoredWorldProject,
): Promise<void> {
  await set(getProjectStorageKey(project.projectId), project);
}

/**
 * 删除本地自定义世界项目。
 */
export async function deleteCustomProject(projectId: string): Promise<void> {
  await del(getProjectStorageKey(projectId));
}

/**
 * 从预设模板创建全新且 ID 唯一的本地世界项目。
 */
export function createProjectFromPreset(
  preset: ProjectPresetKind,
  customName: string,
  now = Date.now(),
): StoredWorldProject {
  const safeName = customName.trim() || '我的文字世界';
  const suffix = now.toString(36);
  const projectId = `proj-${suffix}`;
  const worldId = `custom.${suffix}`;

  let files: WorldFiles;
  if (preset === 'template') {
    const raw = getBuiltinFolderFiles('_template');
    files =
      Object.keys(raw).length > 0
        ? { ...raw }
        : createMinimalWorldFiles(worldId, safeName);
  } else if (preset === 'sample-town') {
    const raw = getBuiltinFolderFiles('sample-town');
    files =
      Object.keys(raw).length > 0
        ? { ...raw }
        : createMinimalWorldFiles(worldId, safeName);
  } else {
    files = createMinimalWorldFiles(worldId, safeName);
  }

  // 移除非世界数据的说明文档
  delete files['README.md'];

  const manifestText = files['world.yaml'] ?? files['world.yml'];
  if (manifestText) {
    try {
      const manifestObj = parseYamlText<Record<string, unknown>>(manifestText);
      if (manifestObj && typeof manifestObj === 'object') {
        manifestObj.id = worldId;
        manifestObj.name = safeName;
        files['world.yaml'] = stringifyYamlData(manifestObj);
        delete files['world.yml'];
      }
    } catch {
      files = createMinimalWorldFiles(worldId, safeName);
    }
  }

  return {
    projectId,
    updatedAt: now,
    files,
  };
}

export function exportProjectJson(project: StoredWorldProject): string {
  return JSON.stringify(
    {
      format: 'meta-mud-world-project',
      version: 1,
      projectId: project.projectId,
      updatedAt: project.updatedAt,
      files: project.files,
    },
    null,
    2,
  );
}

export function importProjectJson(
  rawJson: string,
  now = Date.now(),
  existingProjectIds?: Iterable<string>,
): StoredWorldProject {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('导入失败：JSON 格式无效。');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('导入失败：无效的项目结构。');
  }
  const obj = parsed as Record<string, unknown>;
  const rawFiles = obj.files;
  if (!rawFiles || typeof rawFiles !== 'object' || Array.isArray(rawFiles)) {
    throw new Error('导入失败：缺少 files 文件字典。');
  }

  const files: WorldFiles = {};
  for (const [k, v] of Object.entries(rawFiles as Record<string, unknown>)) {
    if (typeof v === 'string') {
      files[k] = v;
    }
  }
  if (!files['world.yaml'] && !files['world.yml']) {
    throw new Error('导入失败：项目必须包含 world.yaml。');
  }

  const existingSet = new Set(existingProjectIds ?? []);
  const suffix = now.toString(36);
  const rawProjectId =
    typeof obj.projectId === 'string' && obj.projectId.trim()
      ? obj.projectId.trim()
      : `proj-imp-${suffix}`;

  let projectId = rawProjectId;
  if (existingSet.has(projectId)) {
    let candidate = `${rawProjectId}-imp-${suffix}`;
    let seq = 2;
    while (existingSet.has(candidate)) {
      candidate = `${rawProjectId}-imp-${suffix}-${seq}`;
      seq += 1;
    }
    projectId = candidate;
  }

  return {
    projectId,
    updatedAt: now,
    files,
  };
}
