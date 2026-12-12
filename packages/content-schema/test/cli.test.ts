import { execFile } from 'node:child_process';
import { access, mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { promisify } from 'node:util';
import { Engine, createNewGame } from '@mud/engine-core';
import { readWorldDir, runCli } from '../src/node';
import { validFiles } from './fixtures/files';

const execFileAsync = promisify(execFile);

async function createTempWorldDir(
  files: Record<string, string>,
): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), 'mud-测试-'));
  for (const [relPath, content] of Object.entries(files)) {
    const fullPath = path.join(dir, relPath);
    await mkdir(path.dirname(fullPath), { recursive: true });
    await writeFile(fullPath, content, 'utf8');
  }
  return dir;
}

describe('readWorldDir 与 CLI', () => {
  const createdDirs: string[] = [];

  afterEach(async () => {
    while (createdDirs.length > 0) {
      const dir = createdDirs.pop()!;
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('readWorldDir 只收集 .yaml/.yml 文件且路径转为 /', async () => {
    const files = {
      ...validFiles(),
      'README.md': '# 说明文档\n',
      'maps/extra.yml': 'area:\n  id: extra\n  name: 偏殿\nrooms: []\n',
    };
    const dir = await createTempWorldDir(files);
    createdDirs.push(dir);

    const collected = await readWorldDir(dir);
    expect(Object.keys(collected).sort()).toEqual([
      'items/basic.yaml',
      'maps/extra.yml',
      'maps/town.yaml',
      'npcs/town.yaml',
      'world.yaml',
    ]);
    expect('README.md' in collected).toBe(false);
  });

  test('runCli validate 在含中文名临时目录上校验成功返回 0，改坏出口后返回 1', async () => {
    const dir = await createTempWorldDir(validFiles());
    createdDirs.push(dir);

    const logs: string[] = [];
    const errors: string[] = [];
    const io = {
      log: (s: string) => logs.push(s),
      error: (s: string) => errors.push(s),
    };

    const okCode = await runCli(['validate', dir], io);
    expect(okCode).toBe(0);
    expect(errors).toEqual([]);
    expect(logs.join('\n')).toBe(
      '世界「迷你江湖」校验通过（4 个房间，3 件物品）',
    );

    const badMap = validFiles()['maps/town.yaml']!.replace(
      'to: room.inn',
      'to: room.nowhere',
    );
    await writeFile(path.join(dir, 'maps', 'town.yaml'), badMap, 'utf8');

    const logs2: string[] = [];
    const errors2: string[] = [];
    const failCode = await runCli(['validate', dir], {
      log: (s) => logs2.push(s),
      error: (s) => errors2.push(s),
    });
    expect(failCode).toBe(1);
    expect(logs2).toEqual([]);
    expect(errors2.join('\n')).toContain('不存在');
    expect(errors2.join('\n')).toContain('maps/town.yaml › rooms[0].exits[0].to');
  });

  test('runCli build 写出带 2 空格缩进的 JSON 并输出路径', async () => {
    const dir = await createTempWorldDir(validFiles());
    createdDirs.push(dir);
    const outFile = path.join(dir, 'dist', 'world.json');

    const logs: string[] = [];
    const errors: string[] = [];
    const code = await runCli(['build', dir, '--out', outFile], {
      log: (s) => logs.push(s),
      error: (s) => errors.push(s),
    });

    expect(code).toBe(0);
    expect(errors).toEqual([]);
    expect(logs.join('\n')).toContain(outFile);

    const raw = await readFile(outFile, 'utf8');
    expect(raw).toContain('\n  "manifest": {');
    const bundle = JSON.parse(raw);
    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '侠客',
      seed: 1,
    });
    const engine = new Engine(bundle, state);
    expect(engine.dispatch({ type: 'look', playerId: 'p1' }).ok).toBe(true);
  });

  test('未知子命令或参数缺失返回状态码 2 并输出中文用法说明', async () => {
    const logs: string[] = [];
    const errors: string[] = [];
    const io = {
      log: (s: string) => logs.push(s),
      error: (s: string) => errors.push(s),
    };

    expect(await runCli(['unknown'], io)).toBe(2);
    expect(await runCli(['validate'], io)).toBe(2);
    expect(await runCli(['build', 'some-dir'], io)).toBe(2);
    expect(errors.join('\n')).toContain('用法');
  });

  test('build 校验失败时不写出输出文件', async () => {
    const files = validFiles();
    files['maps/town.yaml'] = files['maps/town.yaml']!.replace(
      'to: room.inn',
      'to: room.nowhere',
    );
    const dir = await createTempWorldDir(files);
    createdDirs.push(dir);
    const outFile = path.join(dir, 'dist', 'world.json');

    const logs: string[] = [];
    const errors: string[] = [];
    const code = await runCli(['build', dir, '--out', outFile], {
      log: (s) => logs.push(s),
      error: (s) => errors.push(s),
    });

    expect(code).toBe(1);
    expect(errors.join('\n')).toContain('房间「room.nowhere」不存在');
    await expect(access(outFile)).rejects.toThrow();
  });

  test('直接通过 tsx 运行 src/cli.ts 入口守卫在 Windows 含中文路径下正常执行', async () => {
    const dir = await createTempWorldDir(validFiles());
    createdDirs.push(dir);
    const pkgDir = path.resolve(import.meta.dirname, '..');
    const tsxCli = path.resolve(
      pkgDir,
      '..',
      '..',
      'node_modules',
      'tsx',
      'dist',
      'cli.mjs',
    );

    const { stdout, stderr } = await execFileAsync(
      process.execPath,
      [tsxCli, 'src/cli.ts', 'validate', dir],
      { cwd: pkgDir },
    );

    expect(stderr).toBe('');
    expect(stdout.trim()).toBe('世界「迷你江湖」校验通过（4 个房间，3 件物品）');
  });
});
