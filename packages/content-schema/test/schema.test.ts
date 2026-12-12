import {
  itemsFileSchema,
  manifestSchema,
  mapFileSchema,
  npcsFileSchema,
  zodIssuesToErrors,
} from '../src';

describe('manifestSchema', () => {
  const minimalManifest = {
    id: 'mini-world',
    name: '迷你江湖',
    version: '1.0.0',
    start: {
      room: 'room.square',
      items: [{ item: 'item.pill' }],
    },
    stats: [{ id: '臂力', name: '臂力', kind: 'base' as const, default: 5 }],
    time: {
      ticksPerHour: 60,
      hourNames: ['子', '丑'],
      startHour: 0,
    },
  };

  test('缺省字段按约定默认值补齐', () => {
    const parsed = manifestSchema.parse(minimalManifest);
    expect(parsed.engineVersion).toBe('1');
    expect(parsed.equipmentSlots).toEqual([]);
    expect(parsed.globalFlags).toEqual([]);
    expect(parsed.idRenames).toEqual({});
    expect(parsed.plugins).toEqual([]);
    expect(parsed.start.items).toEqual([{ item: 'item.pill', count: 1 }]);
  });

  test('缺少 name 时产生 path 为 name 的中文错误', () => {
    const { name: _omitted, ...withoutName } = minimalManifest;
    const res = manifestSchema.safeParse(withoutName);
    expect(res.success).toBe(false);
    if (!res.success) {
      const errs = zodIssuesToErrors('world.yaml', res.error);
      expect(errs.some((e) => e.path === 'name')).toBe(true);
      const nameErr = errs.find((e) => e.path === 'name')!;
      expect(nameErr.message).toMatch(/[\u4e00-\u9fff]/);
    }
  });

  test('支持空 stats 数组以及 theme、terms 等可选字段', () => {
    const parsed = manifestSchema.parse({
      ...minimalManifest,
      stats: [],
      equipmentSlots: [{ id: 'weapon', name: '兵器' }],
      currencyStat: '银两',
      theme: {
        colors: { paper: '#f7f1e5', ink: '#1f1b18' },
        fonts: { body: 'serif', title: 'kai' },
      },
      terms: { skill: '武学' },
    });
    expect(parsed.stats).toEqual([]);
    expect(parsed.theme?.colors?.paper).toBe('#f7f1e5');
    expect(parsed.terms).toEqual({ skill: '武学' });
  });

  test('缺少 stats 字段时报错', () => {
    const { stats: _omitted, ...withoutStats } = minimalManifest;
    const res = manifestSchema.safeParse(withoutStats);
    expect(res.success).toBe(false);
    if (!res.success) {
      const errs = zodIssuesToErrors('world.yaml', res.error);
      expect(errs.some((e) => e.path === 'stats')).toBe(true);
    }
  });
});

describe('mapFileSchema', () => {
  test('房间省略 area 时默认采用本文件 area.id，并补齐默认数组与数量', () => {
    const parsed = mapFileSchema.parse({
      area: { id: 'town', name: '小镇' },
      rooms: [
        {
          id: 'room.square',
          name: '广场',
          description: '青石广场。',
          exits: [
            { dir: '北', to: 'room.inn' },
            { dir: '东', to: 'room.gate', requires: { hasItem: 'item.key' } },
          ],
          items: [{ item: 'item.pill' }],
        },
        {
          id: 'room.special',
          area: 'suburb',
          name: '郊外',
          description: '城外小路。',
        },
      ],
    });
    expect(parsed.rooms[0]!.area).toBe('town');
    expect(parsed.rooms[0]!.items).toEqual([{ item: 'item.pill', count: 1 }]);
    expect(parsed.rooms[0]!.npcs).toEqual([]);
    expect(parsed.rooms[0]!.exits[1]!.requires).toEqual({
      hasItem: 'item.key',
    });
    expect(parsed.rooms[1]!.area).toBe('suburb');
    expect(parsed.rooms[1]!.exits).toEqual([]);
  });

  test('嵌套出口报错路径为 rooms[0].exits[1].to', () => {
    const res = mapFileSchema.safeParse({
      area: { id: 'town', name: '小镇' },
      rooms: [
        {
          id: 'room.square',
          name: '广场',
          description: '青石广场。',
          exits: [{ dir: '北', to: 'room.inn' }, { dir: '东' }],
        },
      ],
    });
    expect(res.success).toBe(false);
    if (!res.success) {
      const errs = zodIssuesToErrors('maps/town.yaml', res.error);
      expect(errs[0]!.path).toBe('rooms[0].exits[1].to');
      expect(errs[0]!.message).toMatch(/[\u4e00-\u9fff]/);
    }
  });
});

describe('itemsFileSchema', () => {
  test('不可堆叠物品默认 maxStack=1，可堆叠默认 maxStack=99', () => {
    const parsed = itemsFileSchema.parse({
      items: [
        { id: 'item.key', name: '铜钥匙', description: '一把铜钥匙。' },
        {
          id: 'item.pill',
          name: '金创药',
          description: '疗伤药丸。',
          stackable: true,
          consumable: true,
          use: [{ addStat: { stat: '气血', amount: 30 } }],
        },
        {
          id: 'item.arrow',
          name: '羽箭',
          description: '一束羽箭。',
          stackable: true,
          maxStack: 20,
        },
      ],
    });

    expect(parsed.items[0]).toEqual({
      id: 'item.key',
      name: '铜钥匙',
      description: '一把铜钥匙。',
      stackable: false,
      maxStack: 1,
      modifiers: [],
      consumable: false,
      value: 0,
      tags: [],
    });
    expect(parsed.items[1]!.maxStack).toBe(99);
    expect(parsed.items[1]!.consumable).toBe(true);
    expect(parsed.items[1]!.use).toEqual([
      { addStat: { stat: '气血', amount: 30 } },
    ]);
    expect(parsed.items[2]!.maxStack).toBe(20);
  });
});

describe('npcsFileSchema', () => {
  test('解析 NPC 列表并在缺字段时给出中文报错', () => {
    const ok = npcsFileSchema.parse({
      npcs: [{ id: 'npc.waiter', name: '店小二', description: '勤快的小二。' }],
    });
    expect(ok.npcs).toHaveLength(1);

    const bad = npcsFileSchema.safeParse({
      npcs: [{ id: 'npc.waiter', description: '勤快的小二。' }],
    });
    expect(bad.success).toBe(false);
    if (!bad.success) {
      const errs = zodIssuesToErrors('npcs/town.yaml', bad.error);
      expect(errs[0]!.path).toBe('npcs[0].name');
      expect(errs[0]!.message).toMatch(/[\u4e00-\u9fff]/);
    }
  });
});
