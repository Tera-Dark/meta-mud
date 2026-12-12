import { z } from 'zod';
import {
  builtinConditionSpecs,
  builtinEffectSpecs,
  mergeRuleSpecs,
  normalizeCondition,
  normalizeEffects,
  type SchemaPlugin,
} from '../src';

describe('normalizeCondition', () => {
  test('标量简写填入 primary 字段', () => {
    const res = normalizeCondition(
      { flag: 'x' },
      'maps/town.yaml',
      'rooms[0].exits[0].visibleIf',
      builtinConditionSpecs,
    );
    expect(res.errors).toEqual([]);
    expect(res.value).toEqual({ type: 'flag', flag: 'x' });
    expect(res.refs).toEqual([]);
    expect(res.exprs).toEqual([]);
  });

  test('完整对象形态与 refs 收集', () => {
    const res = normalizeCondition(
      { hasItem: { item: 'item.key', count: 2 } },
      'maps/town.yaml',
      'rooms[0].exits[1].requires',
      builtinConditionSpecs,
    );
    expect(res.errors).toEqual([]);
    expect(res.value).toEqual({ type: 'hasItem', item: 'item.key', count: 2 });
    expect(res.refs).toEqual([
      expect.objectContaining({ kind: 'item', id: 'item.key' }),
    ]);
  });

  test('hasItem 标量简写默认 count 为 1', () => {
    const res = normalizeCondition(
      { hasItem: 'item.key' },
      'maps/town.yaml',
      'requires',
      builtinConditionSpecs,
    );
    expect(res.errors).toEqual([]);
    expect(res.value).toEqual({ type: 'hasItem', item: 'item.key', count: 1 });
    expect(res.refs).toEqual([
      { kind: 'item', id: 'item.key', path: 'requires.hasItem' },
    ]);
  });

  test('all / any / not 嵌套组合', () => {
    const res = normalizeCondition(
      {
        all: [
          { flag: 'a' },
          { not: { flag: 'b' } },
          { any: [{ inRoom: 'room.square' }, { hour: [3, 4] }] },
        ],
      },
      'maps/town.yaml',
      'cond',
      builtinConditionSpecs,
    );
    expect(res.errors).toEqual([]);
    expect(res.value).toEqual({
      type: 'all',
      conds: [
        { type: 'flag', flag: 'a' },
        { type: 'not', cond: { type: 'flag', flag: 'b' } },
        {
          type: 'any',
          conds: [
            { type: 'inRoom', room: 'room.square' },
            { type: 'hour', hours: [3, 4] },
          ],
        },
      ],
    });
    expect(res.refs).toEqual([
      expect.objectContaining({
        kind: 'room',
        id: 'room.square',
        path: 'cond.all[2].any[0].inRoom',
      }),
    ]);
  });

  test('stat 与 chance 规范化', () => {
    const statRes = normalizeCondition(
      { stat: { stat: '臂力', gte: 5, lte: 10 } },
      'a.yaml',
      'c',
      builtinConditionSpecs,
    );
    expect(statRes.errors).toEqual([]);
    expect(statRes.value).toEqual({ type: 'stat', stat: '臂力', gte: 5, lte: 10 });
    expect(statRes.refs).toEqual([
      { kind: 'stat', id: '臂力', path: 'c.stat.stat' },
    ]);

    const chanceRes = normalizeCondition(
      { chance: 0.25 },
      'a.yaml',
      'c',
      builtinConditionSpecs,
    );
    expect(chanceRes.errors).toEqual([]);
    expect(chanceRes.value).toEqual({ type: 'chance', p: 0.25 });
  });

  test('未知条件类型报错且保留传入路径', () => {
    const res = normalizeCondition(
      { fly: 1 },
      'maps/town.yaml',
      'rooms[0].exits[0].requires',
      builtinConditionSpecs,
    );
    expect(res.value).toBeUndefined();
    expect(res.errors).toEqual([
      {
        file: 'maps/town.yaml',
        path: 'rooms[0].exits[0].requires',
        message: '未知的条件类型「fly」',
        severity: 'error',
      },
    ]);
  });

  test('多键条件报错', () => {
    const res = normalizeCondition(
      { flag: 'a', hasItem: 'b' },
      'maps/town.yaml',
      'requires',
      builtinConditionSpecs,
    );
    expect(res.value).toBeUndefined();
    expect(res.errors).toEqual([
      {
        file: 'maps/town.yaml',
        path: 'requires',
        message: '每个条件只能写一个类型',
        severity: 'error',
      },
    ]);
  });

  test('expr 条件不在此处报语法错，但收集到 exprs 中', () => {
    const res = normalizeCondition(
      { expr: '1 +' },
      'maps/town.yaml',
      'rooms[0].exits[0].visibleIf',
      builtinConditionSpecs,
    );
    expect(res.errors).toEqual([]);
    expect(res.value).toEqual({ type: 'expr', expr: '1 +' });
    expect(res.exprs).toEqual([
      { src: '1 +', path: 'rooms[0].exits[0].visibleIf' },
    ]);
  });

  test('非映射、空对象、原型键与参数校验错误都能精准定位路径', () => {
    expect(
      normalizeCondition(null, 'a.yaml', 'cond', builtinConditionSpecs).errors[0],
    ).toEqual({
      file: 'a.yaml',
      path: 'cond',
      message: '条件必须是一个映射对象',
      severity: 'error',
    });

    expect(
      normalizeCondition({}, 'a.yaml', 'cond', builtinConditionSpecs).errors[0],
    ).toEqual({
      file: 'a.yaml',
      path: 'cond',
      message: '条件不能为空对象',
      severity: 'error',
    });

    expect(
      normalizeCondition(
        { constructor: 'x' },
        'a.yaml',
        'cond',
        builtinConditionSpecs,
      ).errors[0],
    ).toEqual({
      file: 'a.yaml',
      path: 'cond',
      message: '未知的条件类型「constructor」',
      severity: 'error',
    });

    const badScalar = normalizeCondition(
      { hasItem: 123 },
      'a.yaml',
      'requires',
      builtinConditionSpecs,
    );
    expect(badScalar.errors[0]!.path).toBe('requires.hasItem');
    expect(badScalar.errors[0]!.message).toMatch(/[\u4e00-\u9fff]/);

    const badExtraKey = normalizeCondition(
      { hasItem: { item: 'item.key', cnt: 2 } },
      'a.yaml',
      'requires',
      builtinConditionSpecs,
    );
    expect(badExtraKey.errors[0]!.path).toBe('requires.hasItem');
    expect(badExtraKey.errors[0]!.message).toMatch(/未知的键/);

    const badNestedNot = normalizeCondition(
      { not: { fly: 1 } },
      'a.yaml',
      'cond',
      builtinConditionSpecs,
    );
    expect(badNestedNot.errors[0]).toEqual({
      file: 'a.yaml',
      path: 'cond.not',
      message: '未知的条件类型「fly」',
      severity: 'error',
    });
  });
});

describe('normalizeEffects', () => {
  test('giveItem 简写补齐默认 count=1 并收集 ref', () => {
    const res = normalizeEffects(
      [{ giveItem: 'item.key' }],
      'items/basic.yaml',
      'items[0].use',
      builtinEffectSpecs,
      builtinConditionSpecs,
    );
    expect(res.errors).toEqual([]);
    expect(res.value).toEqual([
      { type: 'giveItem', item: 'item.key', count: 1 },
    ]);
    expect(res.refs).toEqual([
      { kind: 'item', id: 'item.key', path: 'items[0].use[0].giveItem' },
    ]);
  });

  test('内置效果全覆盖', () => {
    const res = normalizeEffects(
      [
        { text: '你喝了一口茶。' },
        { text: { text: '重要提示', style: 'important' } },
        { setFlag: 'drank' },
        { setFlag: { flag: 'stage', value: 2 } },
        { takeItem: 'item.tea' },
        { addStat: { stat: '气血', amount: 30 } },
        { setStat: { stat: '气血', value: 50 } },
        { moveTo: 'room.square' },
      ],
      'items/basic.yaml',
      'use',
      builtinEffectSpecs,
      builtinConditionSpecs,
    );
    expect(res.errors).toEqual([]);
    expect(res.value).toEqual([
      { type: 'text', text: '你喝了一口茶。' },
      { type: 'text', text: '重要提示', style: 'important' },
      { type: 'setFlag', flag: 'drank', value: true },
      { type: 'setFlag', flag: 'stage', value: 2 },
      { type: 'takeItem', item: 'item.tea', count: 1 },
      { type: 'addStat', stat: '气血', amount: 30 },
      { type: 'setStat', stat: '气血', value: 50 },
      { type: 'moveTo', room: 'room.square' },
    ]);
    expect(res.refs.map((r) => [r.kind, r.id])).toEqual([
      ['item', 'item.tea'],
      ['stat', '气血'],
      ['stat', '气血'],
      ['room', 'room.square'],
    ]);
  });

  test('if 效果递归规范化并拼接内部路径', () => {
    const res = normalizeEffects(
      [
        {
          if: {
            cond: { expr: '1 +' },
            then: [{ text: 'ok' }, { unknownEff: 1 }],
            else: [{ moveTo: 'room.gate' }],
          },
        },
      ],
      'items/basic.yaml',
      'use',
      builtinEffectSpecs,
      builtinConditionSpecs,
    );
    expect(res.value).toBeUndefined();
    expect(res.exprs).toEqual([{ src: '1 +', path: 'use[0].if.cond' }]);
    expect(res.refs).toEqual([
      { kind: 'room', id: 'room.gate', path: 'use[0].if.else[0].moveTo' },
    ]);
    expect(res.errors).toEqual([
      {
        file: 'items/basic.yaml',
        path: 'use[0].if.then[1]',
        message: '未知的效果类型「unknownEff」',
        severity: 'error',
      },
    ]);
  });

  test('多键效果报错', () => {
    const res = normalizeEffects(
      [{ text: 'a', moveTo: 'room.square' }],
      'items/basic.yaml',
      'use',
      builtinEffectSpecs,
      builtinConditionSpecs,
    );
    expect(res.value).toBeUndefined();
    expect(res.errors).toEqual([
      {
        file: 'items/basic.yaml',
        path: 'use[0]',
        message: '每个效果只能写一个类型',
        severity: 'error',
      },
    ]);
  });

  test('非数组效果列表、空对象与元素非对象均报错', () => {
    const notArray = normalizeEffects(
      { text: 'a' },
      'items/basic.yaml',
      'use',
      builtinEffectSpecs,
      builtinConditionSpecs,
    );
    expect(notArray.errors[0]).toEqual({
      file: 'items/basic.yaml',
      path: 'use',
      message: '效果列表必须是数组',
      severity: 'error',
    });

    const badItems = normalizeEffects(
      [{}, 'bad'],
      'items/basic.yaml',
      'use',
      builtinEffectSpecs,
      builtinConditionSpecs,
    );
    expect(badItems.errors).toEqual([
      {
        file: 'items/basic.yaml',
        path: 'use[0]',
        message: '效果不能为空对象',
        severity: 'error',
      },
      {
        file: 'items/basic.yaml',
        path: 'use[1]',
        message: '效果必须是一个映射对象',
        severity: 'error',
      },
    ]);
  });

  test('支持插件合并后的自定义条件与效果', () => {
    const plugin: SchemaPlugin = {
      name: 'karma',
      conditions: {
        karmaAtLeast: {
          primary: 'min',
          params: z.object({ min: z.number() }),
        },
      },
      effects: {
        blessNpc: {
          primary: 'npc',
          params: z.object({ npc: z.string().min(1), power: z.number().default(1) }),
          refs: (p) => [{ kind: 'npc', id: p.npc as string, path: 'npc' }],
        },
      },
    };
    const merged = mergeRuleSpecs([plugin]);
    const res = normalizeEffects(
      [
        {
          if: {
            cond: { karmaAtLeast: 5 },
            then: [{ blessNpc: 'npc.waiter' }],
          },
        },
      ],
      'events/test.yaml',
      'actions',
      merged.effects,
      merged.conditions,
    );
    expect(res.errors).toEqual([]);
    expect(res.value).toEqual([
      {
        type: 'if',
        cond: { type: 'karmaAtLeast', min: 5 },
        then: [{ type: 'blessNpc', npc: 'npc.waiter', power: 1 }],
      },
    ]);
    expect(res.refs).toEqual([
      {
        kind: 'npc',
        id: 'npc.waiter',
        path: 'actions[0].if.then[0].blessNpc',
      },
    ]);
  });
});
