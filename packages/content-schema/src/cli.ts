import type { WorldBundle } from '@mud/engine-core';
import { realpathSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileWorld } from './compile';
import { formatErrors } from './errors';
import { readWorldDir } from './node/readWorldDir';

export interface CliIo {
  log(s: string): void;
  error(s: string): void;
}

const USAGE_TEXT = [
  '用法：',
  '  mud-world validate <世界目录>',
  '  mud-world build <世界目录> --out <输出文件>',
].join('\n');

function parseBuildArgs(
  args: readonly string[],
): { dir: string; outFile: string } | undefined {
  let dir: string | undefined;
  let outFile: string | undefined;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (arg === '--out') {
      const next = args[i + 1];
      if (!next || next.startsWith('-')) {
        return undefined;
      }
      outFile = next;
      i++;
    } else if (arg.startsWith('--out=')) {
      const val = arg.slice('--out='.length);
      if (!val) {
        return undefined;
      }
      outFile = val;
    } else if (arg.startsWith('-')) {
      return undefined;
    } else if (dir === undefined) {
      dir = arg;
    } else {
      return undefined;
    }
  }

  if (!dir || !outFile) {
    return undefined;
  }
  return { dir, outFile };
}

async function loadAndCompileWorld(
  dir: string,
  io: CliIo,
): Promise<WorldBundle | undefined> {
  let files;
  try {
    files = await readWorldDir(dir);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    io.error(`无法读取世界目录「${dir}」：${msg}`);
    return undefined;
  }

  const res = compileWorld(files);
  if (res.warnings.length > 0) {
    io.error(formatErrors(res.warnings));
  }
  if (!res.ok) {
    io.error(formatErrors(res.errors));
    return undefined;
  }
  return res.bundle;
}

/**
 * 执行世界校验或构建命令行操作，返回进程退出码（0 成功，1 校验/读取失败，2 参数错误）。
 */
export async function runCli(
  argv: string[],
  io: CliIo = { log: (s) => console.log(s), error: (s) => console.error(s) },
): Promise<number> {
  const [subcommand, ...rest] = argv;

  if (subcommand === 'validate') {
    if (rest.length !== 1 || !rest[0] || rest[0].startsWith('-')) {
      io.error(USAGE_TEXT);
      return 2;
    }
    const bundle = await loadAndCompileWorld(rest[0], io);
    if (!bundle) {
      return 1;
    }

    const roomCount = Object.keys(bundle.rooms).length;
    const itemCount = Object.keys(bundle.items).length;
    io.log(
      `世界「${bundle.manifest.name}」校验通过（${roomCount} 个房间，${itemCount} 件物品）`,
    );
    return 0;
  }

  if (subcommand === 'build') {
    const parsed = parseBuildArgs(rest);
    if (!parsed) {
      io.error(USAGE_TEXT);
      return 2;
    }

    const bundle = await loadAndCompileWorld(parsed.dir, io);
    if (!bundle) {
      return 1;
    }

    const outPath = path.resolve(parsed.outFile);
    try {
      await mkdir(path.dirname(outPath), { recursive: true });
      await writeFile(outPath, `${JSON.stringify(bundle, null, 2)}\n`, 'utf8');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      io.error(`无法写入输出文件「${parsed.outFile}」：${msg}`);
      return 1;
    }
    io.log(`已构建世界包：${parsed.outFile}`);
    return 0;
  }

  io.error(USAGE_TEXT);
  return 2;
}

function isMainModule(): boolean {
  const entry = process.argv[1];
  if (!entry) {
    return false;
  }
  try {
    const entryPath = realpathSync(path.resolve(entry));
    const selfPath = realpathSync(fileURLToPath(import.meta.url));
    return process.platform === 'win32'
      ? entryPath.toLowerCase() === selfPath.toLowerCase()
      : entryPath === selfPath;
  } catch {
    return false;
  }
}

if (isMainModule()) {
  process.exit(await runCli(process.argv.slice(2)));
}
