import {
  formatErrors,
  formatPath,
  parseYamlFile,
  zodIssuesToErrors,
} from '../src';
import { z } from 'zod';

describe('parseYamlFile', () => {
  test('去除 BOM 并接受 CRLF 换行', () => {
    const res = parseYamlFile(
      'world.yaml',
      '\uFEFFname: 小镇\r\nversion: "1"\r\n',
    );
    expect(res.errors).toEqual([]);
    expect(res.data).toEqual({ name: '小镇', version: '1' });
  });

  test('YAML 语法错误返回包含文件名和行号的错误', () => {
    const res = parseYamlFile('maps/town.yaml', 'name: 小镇\nbad: [unclosed\n');
    expect(res.data).toBeUndefined();
    expect(res.errors).toHaveLength(1);
    expect(res.errors[0]!.file).toBe('maps/town.yaml');
    expect(res.errors[0]!.severity).toBe('error');
    expect(res.errors[0]!.message).toMatch(/YAML 语法错误（第 \d+ 行）：/);
  });

  test('YAML 缩进错误返回单条语法错误', () => {
    const res = parseYamlFile('items/basic.yaml', 'items:\n  - a\n - b\n');
    expect(res.data).toBeUndefined();
    expect(res.errors).toHaveLength(1);
    expect(res.errors[0]!.message).toMatch(/第 \d+ 行/);
  });

  test('YAML 重复键被报错拦截', () => {
    const res = parseYamlFile('world.yaml', 'name: 甲\nname: 乙\n');
    expect(res.errors).toHaveLength(1);
    expect(res.errors[0]!.message).toMatch(/第 2 行/);
  });
});

describe('formatErrors 与 zodIssuesToErrors', () => {
  test('formatErrors 按 {file} › {path}：{message} 格式化', () => {
    const text = formatErrors([
      {
        file: 'maps/town.yaml',
        path: 'rooms[0].exits[1].to',
        message: '房间「room.nowhere」不存在',
        severity: 'error',
      },
      {
        file: 'world.yaml',
        path: '',
        message: '缺少 world.yaml',
        severity: 'error',
      },
    ]);
    expect(text).toBe(
      'maps/town.yaml › rooms[0].exits[1].to：房间「room.nowhere」不存在\n' +
        'world.yaml：缺少 world.yaml',
    );
  });

  test('formatPath 正确拼接点与数组下标路径', () => {
    expect(formatPath(['name'])).toBe('name');
    expect(formatPath(['rooms', 0, 'exits', 1, 'to'])).toBe(
      'rooms[0].exits[1].to',
    );
    expect(formatPath([0, 'if', 'then', 1], 'use')).toBe('use[0].if.then[1]');
  });

  test('zodIssuesToErrors 将 zod 问题转换为中文 WorldError[]', () => {
    const schema = z.object({
      rooms: z.array(
        z.object({
          exits: z.array(z.object({ to: z.string() })),
        }),
      ),
    });
    const parsed = schema.safeParse({
      rooms: [{ exits: [{ to: 'a' }, {}] }],
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      const errs = zodIssuesToErrors('maps/town.yaml', parsed.error);
      expect(errs).toHaveLength(1);
      expect(errs[0]!.file).toBe('maps/town.yaml');
      expect(errs[0]!.path).toBe('rooms[0].exits[1].to');
      expect(errs[0]!.severity).toBe('error');
      expect(errs[0]!.message).toMatch(/[\u4e00-\u9fff]/);
    }
  });
});
