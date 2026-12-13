import { Engine, createNewGame } from '@mud/engine-core';
import { z } from 'zod';
import * as contentSchemaPkg from '../src';
import { compileWorld, type SchemaPlugin } from '../src';
import { validFiles } from './fixtures/files';

describe('compileWorld', () => {
  test('最小合法世界编译成功且产物可直接驱动引擎运行', () => {
    const res = compileWorld(validFiles());
    expect(res.ok).toBe(true);
    expect(res.warnings).toEqual([]);
    if (!res.ok) return;

    expect(Object.keys(res.bundle.rooms)).toContain('room.square');
    expect(res.bundle.rooms['room.square']!.exits[1]!.requires).toEqual({
      type: 'hasItem',
      item: 'item.key',
      count: 1,
    });

    const state = createNewGame(res.bundle, {
      playerId: 'p1',
      playerName: '无名侠客',
      seed: 1,
    });
    const engine = new Engine(res.bundle, state);
    const moveRes = engine.dispatch({ type: 'move', playerId: 'p1', dir: '北' });
    expect(moveRes.ok).toBe(true);
    expect(engine.state.players.p1!.room).toBe('room.inn');
  });

  test('出口指向不存在房间时精准定位文件、路径与中文报错', () => {
    const files = validFiles();
    files['maps/town.yaml'] = files['maps/town.yaml']!.replace(
      'to: room.inn',
      'to: room.nowhere',
    );

    const res = compileWorld(files);
    expect(res.ok).toBe(false);
    if (res.ok) return;

    expect(res.errors).toContainEqual({
      file: 'maps/town.yaml',
      path: 'rooms[0].exits[0].to',
      message: '房间「room.nowhere」不存在',
      severity: 'error',
    });
  });

  test('两个地图文件存在相同房间 ID 时报重复 ID 错误并指明另一文件', () => {
    const files = validFiles();
    files['maps/extra.yaml'] = `area:
  id: suburb
  name: 郊外
rooms:
  - id: room.square
    name: 重复广场
    description: 重复定义的房间。
`;

    const res = compileWorld(files);
    expect(res.ok).toBe(false);
    if (res.ok) return;

    const dupErr = res.errors.find((e) => e.file === 'maps/extra.yaml');
    expect(dupErr).toBeDefined();
    expect(dupErr!.path).toBe('rooms[0].id');
    expect(dupErr!.message).toContain('重复的 ID「room.square」');
    expect(dupErr!.message).toContain('maps/town.yaml');
  });

  test('各类别（区域、物品、NPC、属性、装备槽）均检查重复 ID', () => {
    const files = validFiles();
    files['maps/dup_area.yaml'] = `area:
  id: town
  name: 另一个小镇
rooms: []
`;
    files['items/dup.yaml'] = `items:
  - id: item.key
    name: 重复钥匙
    description: 重复的物品。
`;
    files['npcs/dup.yaml'] = `npcs:
  - id: npc.waiter
    name: 重复小二
    description: 重复的 NPC。
`;
    files['world.yaml'] = files['world.yaml']!
      .replace(
        '  - id: 银两',
        '  - id: 臂力\n    name: 重复臂力\n    kind: base\n  - id: 银两',
      )
      .replace(
        '  - id: body',
        '  - id: weapon\n    name: 重复槽\n  - id: body',
      );

    const res = compileWorld(files);
    expect(res.ok).toBe(false);
    if (res.ok) return;

    const msgs = res.errors.map((e) => e.message);
    expect(msgs.some((m) => m.includes('重复的 ID「town」'))).toBe(true);
    expect(msgs.some((m) => m.includes('重复的 ID「item.key」'))).toBe(true);
    expect(msgs.some((m) => m.includes('重复的 ID「npc.waiter」'))).toBe(true);
    expect(msgs.some((m) => m.includes('重复的 ID「臂力」'))).toBe(true);
    expect(msgs.some((m) => m.includes('重复的 ID「weapon」'))).toBe(true);
  });

  test('同一房间出口方向重复报错', () => {
    const files = validFiles();
    files['maps/town.yaml'] = files['maps/town.yaml']!.replace(
      'dir: 东',
      'dir: 北',
    );

    const res = compileWorld(files);
    expect(res.ok).toBe(false);
    if (res.ok) return;

    expect(res.errors).toContainEqual({
      file: 'maps/town.yaml',
      path: 'rooms[0].exits[1].dir',
      message: '出口方向「北」重复',
      severity: 'error',
    });
  });

  test('属性公式循环引用报错且每条环只报一次', () => {
    const files = validFiles();
    files['world.yaml'] = files['world.yaml']!.replace(
      '  - id: 攻击\n    name: 攻击\n    kind: derived\n    formula: 臂力 * 2 + 身法',
      '  - id: 甲\n    name: 甲\n    kind: derived\n    formula: 乙 + 1\n  - id: 乙\n    name: 乙\n    kind: derived\n    formula: 甲 + 1',
    );

    const res = compileWorld(files);
    expect(res.ok).toBe(false);
    if (res.ok) return;

    const cycleErrors = res.errors.filter((e) =>
      e.message.startsWith('属性公式循环引用：'),
    );
    expect(cycleErrors).toHaveLength(1);
    expect(cycleErrors[0]!.message).toBe('属性公式循环引用：甲 → 乙 → 甲');
  });

  test('属性公式引用未定义属性报错，但允许 self. 前缀引用已定义属性', () => {
    const files = validFiles();
    files['world.yaml'] = files['world.yaml']!
      .replace('formula: 臂力 * 2 + 身法', 'formula: 力量 * 2')
      .replace('max: 根骨 * 10 + 50', 'max: self.根骨 * 10 + 50');

    const res = compileWorld(files);
    expect(res.ok).toBe(false);
    if (res.ok) return;

    expect(res.errors).toContainEqual({
      file: 'world.yaml',
      path: 'stats[3].formula',
      message: '属性公式里的「力量」不是已定义的属性',
      severity: 'error',
    });
    expect(
      res.errors.some((e) => e.message.includes('根骨')),
    ).toBe(false);
  });

  test('derived 缺 formula 或 resource 缺 max 报错', () => {
    const files = validFiles();
    files['world.yaml'] = files['world.yaml']!
      .replace('    formula: 臂力 * 2 + 身法\n', '')
      .replace('    max: 根骨 * 10 + 50\n', '');

    const res = compileWorld(files);
    expect(res.ok).toBe(false);
    if (res.ok) return;

    expect(res.errors).toContainEqual({
      file: 'world.yaml',
      path: 'stats[3].formula',
      message: 'derived属性必须填写 formula',
      severity: 'error',
    });
    expect(res.errors).toContainEqual({
      file: 'world.yaml',
      path: 'stats[4].max',
      message: 'resource属性必须填写 max',
      severity: 'error',
    });
  });

  test('条件 expr 语法错误报公式语法错误，未知变量报无法识别', () => {
    const files = validFiles();
    files['maps/town.yaml'] = files['maps/town.yaml']!
      .replace(
        'visibleIf:\n          flag: cellar_found',
        'visibleIf:\n          expr: "1 +"',
      )
      .replace(
        'requires:\n          hasItem: item.key',
        'requires:\n          expr: "player.臂力 >= 5 && flag.ok && time.hour >= 0 && time.day >= 1 && 未知变量 > 0"',
      );

    const res = compileWorld(files);
    expect(res.ok).toBe(false);
    if (res.ok) return;

    const syntaxErr = res.errors.find(
      (e) => e.path === 'rooms[0].exits[2].visibleIf',
    );
    expect(syntaxErr).toBeDefined();
    expect(syntaxErr!.message).toMatch(/^公式语法错误：/);

    const identErr = res.errors.find(
      (e) => e.path === 'rooms[0].exits[1].requires',
    );
    expect(identErr).toEqual({
      file: 'maps/town.yaml',
      path: 'rooms[0].exits[1].requires',
      message: '表达式里的「未知变量」无法识别',
      severity: 'error',
    });
  });

  test('条件 expr 不允许 self.、time.year 或未定义 player.<stat>', () => {
    const files = validFiles();
    files['maps/town.yaml'] = files['maps/town.yaml']!.replace(
      'visibleIf:\n          flag: cellar_found',
      'visibleIf:\n          expr: "self.臂力 + player.内力 + time.year > 0"',
    );

    const res = compileWorld(files);
    expect(res.ok).toBe(false);
    if (res.ok) return;

    expect(res.errors.map((e) => e.message)).toEqual([
      '表达式里的「self.臂力」无法识别',
      '表达式里的「player.内力」无法识别',
      '表达式里的「time.year」无法识别',
    ]);
  });

  test('中文 ID（如 房间.广场、房间.客栈）互相引用编译成功', () => {
    const files = validFiles();
    for (const key of Object.keys(files)) {
      files[key] = files[key]!
        .replaceAll('room.square', '房间.广场')
        .replaceAll('room.inn', '房间.客栈');
    }

    const res = compileWorld(files);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(Object.keys(res.bundle.rooms)).toContain('房间.广场');
    expect(Object.keys(res.bundle.rooms)).toContain('房间.客栈');
    expect(res.bundle.rooms['房间.广场']!.exits[0]!.to).toBe('房间.客栈');
  });

  test('未识别路径产生 warning 但仍编译成功，且保留 warnings 字段', () => {
    const files = validFiles();
    files['notes/readme.yaml'] = 'note: 创作笔记\n';

    const res = compileWorld(files);
    expect(res.ok).toBe(true);
    expect(res.warnings).toEqual([
      {
        file: 'notes/readme.yaml',
        path: '',
        message: '未识别的文件，已忽略',
        severity: 'warning',
      },
    ]);
  });

  test('缺少 world.yaml 报错', () => {
    const files = validFiles();
    delete files['world.yaml'];

    const res = compileWorld(files);
    expect(res.ok).toBe(false);
    if (res.ok) return;

    expect(res.errors).toContainEqual({
      file: 'world.yaml',
      path: '',
      message: '缺少 world.yaml',
      severity: 'error',
    });
  });

  test('校验 currencyStat 必须是 base 属性、time 配置、各类跨引用及 idRenames 警告', () => {
    const files = validFiles();
    files['world.yaml'] = files['world.yaml']!
      .replace('currencyStat: 银两', 'currencyStat: 攻击')
      .replace(
        'hourNames: [子, 丑, 寅, 卯, 辰, 巳, 午, 未, 申, 酉, 戌, 亥]',
        'hourNames: [子, 丑]',
      )
      .replace('startHour: 4', 'startHour: 5')
      .replace(
        'globalFlags:\n  - town_alarm',
        'globalFlags:\n  - town_alarm\nidRenames:\n  old.item: item.missing',
      );
    files['items/basic.yaml'] = files['items/basic.yaml']!
      .replace('slot: weapon', 'slot: ring')
      .replace('stat: 气血', 'stat: 灵力');
    files['maps/town.yaml'] = files['maps/town.yaml']!
      .replace('npc.waiter', 'npc.ghost')
      .replace('item: item.sword', 'item: item.missing_sword');

    const res = compileWorld(files);
    expect(res.ok).toBe(false);
    expect(res.warnings).toContainEqual(
      expect.objectContaining({
        file: 'world.yaml',
        path: 'idRenames.old.item',
        severity: 'warning',
      }),
    );
    if (res.ok) return;

    const msgs = res.errors.map((e) => e.message);
    expect(msgs.some((m) => m.includes('base 属性'))).toBe(true);
    expect(msgs.some((m) => m.includes('startHour'))).toBe(true);
    expect(msgs).toContain('装备槽「ring」不存在');
    expect(msgs).toContain('属性「灵力」不存在');
    expect(msgs).toContain('NPC「npc.ghost」不存在');
    expect(msgs).toContain('物品「item.missing_sword」不存在');
  });

  test('idRenames 目标存在时不产生警告，目标不存在时仅产生警告不阻塞编译', () => {
    const files = validFiles();
    files['world.yaml'] +=
      '\nidRenames:\n  old.sword: item.sword\n  old.missing: room.gone\n';

    const res = compileWorld(files);
    expect(res.ok).toBe(true);
    expect(res.warnings).toHaveLength(1);
    expect(res.warnings[0]!.file).toBe('world.yaml');
    expect(res.warnings[0]!.path).toBe('idRenames.old.missing');
    expect(res.warnings[0]!.severity).toBe('warning');
  });

  test('支持插件 SchemaPlugin 扩展条件与效果并校验其 refs', () => {
    const plugin: SchemaPlugin = {
      name: 'npc-bless',
      effects: {
        blessNpc: {
          primary: 'npc',
          params: z.object({ npc: z.string().min(1) }),
          refs: (p) => [{ kind: 'npc', id: p.npc as string, path: 'npc' }],
        },
      },
    };
    const files = validFiles();
    files['items/basic.yaml'] = files['items/basic.yaml']!.replace(
      '      - text: 你服下金创药，气血恢复了。',
      '      - blessNpc: npc.nobody',
    );

    const res = compileWorld(files, { plugins: [plugin] });
    expect(res.ok).toBe(false);
    if (res.ok) return;

    expect(res.errors).toContainEqual({
      file: 'items/basic.yaml',
      path: 'items[2].use[1].blessNpc',
      message: 'NPC「npc.nobody」不存在',
      severity: 'error',
    });
  });

  test('主入口 src/index.ts 不导出 Node 专属函数 readWorldDir 或 runCli', () => {
    expect('readWorldDir' in contentSchemaPkg).toBe(false);
    expect('runCli' in contentSchemaPkg).toBe(false);
  });

  test('resource.max 参与循环引用检查，且三节点循环只报一条路径', () => {
    const files = validFiles();
    files['world.yaml'] = files['world.yaml']!
      .replace(
        '    formula: 臂力 * 2 + 身法',
        '    formula: 气血 + 1',
      )
      .replace(
        '    max: 根骨 * 10 + 50',
        '    max: 身法 + 1',
      )
      .replace(
        '  - id: 身法\n    name: 身法\n    kind: base\n    default: 3',
        '  - id: 身法\n    name: 身法\n    kind: derived\n    formula: 攻击 * 2',
      );

    const res = compileWorld(files);
    expect(res.ok).toBe(false);
    if (res.ok) return;

    const cycleErrors = res.errors.filter((e) =>
      e.message.startsWith('属性公式循环引用：'),
    );
    expect(cycleErrors).toHaveLength(1);
    expect(cycleErrors[0]!.message).toBe(
      '属性公式循环引用：身法 → 攻击 → 气血 → 身法',
    );
  });

  test('物品 use 中嵌套 if.cond 的 expr 错误也在 normalizer 记录的路径报告', () => {
    const files = validFiles();
    files['items/basic.yaml'] = files['items/basic.yaml']!.replace(
      '      - text: 你服下金创药，气血恢复了。',
      '      - if:\n          cond:\n            expr: "1 +"\n          then:\n            - text: 测试',
    );

    const res = compileWorld(files);
    expect(res.ok).toBe(false);
    if (res.ok) return;

    const exprErr = res.errors.find((e) => e.path === 'items[2].use[1].if.cond');
    expect(exprErr).toBeDefined();
    expect(exprErr!.message).toMatch(/^公式语法错误：/);
  });

  test('支持 world.yml 且编译失败时仍保留 warnings', () => {
    const files = validFiles();
    files['world.yml'] = files['world.yaml']!;
    delete files['world.yaml'];
    files['notes/extra.yaml'] = 'note: 笔记\n';
    files['maps/town.yaml'] = files['maps/town.yaml']!.replace(
      'to: room.inn',
      'to: room.missing',
    );

    const res = compileWorld(files);
    expect(res.ok).toBe(false);
    expect(res.warnings).toHaveLength(1);
    expect(res.warnings[0]!.message).toBe('未识别的文件，已忽略');
    if (res.ok) return;
    expect(res.errors.some((e) => e.message === '房间「room.missing」不存在')).toBe(
      true,
    );
  });

  test('房间支持整数 pos 坐标并在非整数坐标时报错', () => {
    const files = validFiles();
    files['maps/town.yaml'] = files['maps/town.yaml']!.replace(
      '    name: 广场',
      '    name: 广场\n    pos:\n      x: 0\n      y: 0',
    );
    const okRes = compileWorld(files);
    expect(okRes.ok).toBe(true);
    if (!okRes.ok) return;
    expect(okRes.bundle.rooms['room.square']?.pos).toEqual({ x: 0, y: 0 });

    const badFiles = validFiles();
    badFiles['maps/town.yaml'] = badFiles['maps/town.yaml']!.replace(
      '    name: 广场',
      '    name: 广场\n    pos:\n      x: 1.5\n      y: 0',
    );
    const badRes = compileWorld(badFiles);
    expect(badRes.ok).toBe(false);
  });

  test('支持 manifest.rarities 与物品 rarity 编译传递', () => {
    const files = validFiles();
    files['world.yaml'] =
      files['world.yaml']! +
      '\nrarities:\n  rare:\n    name: 精品\n    color: "#2b5c8f"\n';
    files['items/basic.yaml'] = files['items/basic.yaml']!.replace(
      '    name: 木剑',
      '    name: 木剑\n    rarity: rare',
    );
    const res = compileWorld(files);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.bundle.manifest.rarities?.rare).toEqual({
      name: '精品',
      color: '#2b5c8f',
    });
    expect(res.bundle.items['item.sword']?.rarity).toBe('rare');
  });
});
