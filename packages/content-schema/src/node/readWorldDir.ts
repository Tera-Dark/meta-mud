import { readFile, readdir, stat } from 'node:fs/promises';
import * as path from 'node:path';
import type { WorldFiles } from '../files';

function isWorldScriptFile(name: string): boolean {
  const lower = name.toLowerCase();
  return lower.endsWith('.yaml') || lower.endsWith('.yml') || lower.endsWith('.ink');
}

function toPosixPath(relPath: string): string {
  return relPath.split(path.sep).join('/').replace(/\\/g, '/');
}

async function collectWorldPaths(
  rootDir: string,
  currentDir: string,
  out: string[],
): Promise<void> {
  const entries = await readdir(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      await collectWorldPaths(rootDir, fullPath, out);
    } else if (entry.isFile()) {
      if (isWorldScriptFile(entry.name)) {
        out.push(toPosixPath(path.relative(rootDir, fullPath)));
      }
    } else if (entry.isSymbolicLink()) {
      const targetStat = await stat(fullPath);
      if (targetStat.isDirectory()) {
        await collectWorldPaths(rootDir, fullPath, out);
      } else if (targetStat.isFile() && isWorldScriptFile(entry.name)) {
        out.push(toPosixPath(path.relative(rootDir, fullPath)));
      }
    }
  }
}

/**
 * 递归读取世界包目录中的所有 `.yaml` / `.yml` / `.ink` 文件，返回以 `/` 分隔相对路径为键的 `WorldFiles`。
 */
export async function readWorldDir(dir: string): Promise<WorldFiles> {
  const rootDir = path.resolve(dir);
  const relPaths: string[] = [];
  await collectWorldPaths(rootDir, rootDir, relPaths);
  relPaths.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  const files: WorldFiles = {};
  for (const relPath of relPaths) {
    const fullPath = path.join(rootDir, ...relPath.split('/'));
    files[relPath] = await readFile(fullPath, 'utf8');
  }
  return files;
}
