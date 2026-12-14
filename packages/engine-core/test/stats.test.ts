import {
  ExprEvalError,
  LOG_LIMIT,
  collectModifierSources,
  collectModifiers,
  createNewGame,
  getStat,
  getStatBreakdown,
  getStatMax,
} from '../src';
import { miniWorld } from './fixtures/miniWorld';

test('新游戏初始值', () => {
  const b = miniWorld();
  const s = createNewGame(b, { playerId: 'p1', playerName: '张三', seed: 1 });
  const p = s.players.p1!;

  expect(getStat(b, p, '臂力')).toBe(5);
  expect(getStat(b, p, '攻击')).toBe(13);
  expect(getStatMax(b, p, '气血')).toBe(90);
  expect(getStat(b, p, '气血')).toBe(90);
  expect(getStat(b, p, '银两')).toBe(100);
  expect(s.world.tick).toBe(240);
  expect(p.visitedRooms['room.square']).toBe(true);
  expect(p.inventory).toEqual([{ item: 'item.pill', count: 2 }]);
  expect(JSON.parse(JSON.stringify(s))).toEqual(s);
});

test('装备修正器作用于基础与派生属性', () => {
  const b = miniWorld();
  const s = createNewGame(b, { playerId: 'p1', playerName: '张三', seed: 1 });
  const p = s.players.p1!;
  const q = structuredClone(p);
  q.equipment.weapon = 'item.sword';

  expect(getStat(b, q, '臂力')).toBe(7);
  expect(getStat(b, q, '攻击')).toBeCloseTo(18.7);
});

test('资源当前值超过上限时按上限读', () => {
  const b = miniWorld();
  const s = createNewGame(b, { playerId: 'p1', playerName: '张三', seed: 1 });
  const p = s.players.p1!;
  const q = structuredClone(p);
  q.stats['气血'] = 500;

  expect(getStat(b, q, '气血')).toBe(90);
});

test('新游戏状态初始化与引用隔离', () => {
  const b = miniWorld();
  const s = createNewGame(b, { playerId: 'p1', playerName: '张三', seed: -1 });
  const p = s.players.p1!;

  expect(LOG_LIMIT).toBe(200);
  expect(s.schemaVersion).toBe(1);
  expect(s.worldId).toBe(b.manifest.id);
  expect(s.worldVersion).toBe(b.manifest.version);
  expect(s.rng).toBe(0xffffffff);
  expect(s.legacy).toEqual({});
  expect(s.world.flags).toEqual({});
  expect(p.equipment).toEqual({ weapon: null, body: null });
  expect(p.flags).toEqual({});
  expect(p.log).toEqual([]);
  expect('攻击' in p.stats).toBe(false);

  // 修改状态中的物品不会污染世界包
  p.inventory[0]!.count = 99;
  s.world.roomItems['room.inn']![0]!.count = 5;
  expect(b.manifest.start.items).toEqual([{ item: 'item.pill', count: 2 }]);
  expect(b.rooms['room.inn']!.items).toEqual([{ item: 'item.sword', count: 1 }]);
});

test('多件装备修正器按 (基础 + Σadd) × (1 + Σmul) 合并并可作用于资源上限', () => {
  const b = miniWorld();
  b.items['item.robe'] = {
    id: 'item.robe',
    name: '布衣',
    description: '轻便的布衣。',
    stackable: false,
    maxStack: 1,
    slot: 'body',
    modifiers: [
      { stat: '臂力', add: 3, mul: 0.1 },
      { stat: '攻击', mul: 0.2 },
      { stat: '气血', add: 10, mul: 0.2 },
    ],
    consumable: false,
    value: 0,
    tags: [],
  };

  const s = createNewGame(b, { playerId: 'p1', playerName: '张三', seed: 1 });
  const p = structuredClone(s.players.p1!);
  p.equipment.weapon = 'item.sword';
  p.equipment.body = 'item.robe';

  expect(collectModifiers(b, p)).toHaveLength(5);
  // 臂力: (5 + 2 + 3) * (1 + 0.1) = 11
  expect(getStat(b, p, '臂力')).toBeCloseTo(11);
  // 攻击: (11 * 2 + 3) * (1 + 0.1 + 0.2) = 25 * 1.3 = 32.5
  expect(getStat(b, p, '攻击')).toBeCloseTo(32.5);
  // 气血上限: (90 + 10) * (1 + 0.2) = 120；当前值为 90
  expect(getStatMax(b, p, '气血')).toBeCloseTo(120);
  expect(getStat(b, p, '气血')).toBe(90);

  p.stats['气血'] = 200;
  expect(getStat(b, p, '气血')).toBeCloseTo(120);
});

test('派生公式与资源上限公式支持 self.x 路径并支持菱形依赖', () => {
  const b = miniWorld();
  b.manifest.stats = [
    { id: '臂力', name: '臂力', kind: 'base', default: 5 },
    { id: '根骨', name: '根骨', kind: 'base', default: 4 },
    { id: '身法', name: '身法', kind: 'base', default: 3 },
    { id: '内劲', name: '内劲', kind: 'derived', formula: 'self.臂力 + 1' },
    { id: '外功', name: '外功', kind: 'derived', formula: '臂力 * 2' },
    { id: '攻击', name: '攻击', kind: 'derived', formula: '内劲 + 外功 + self.身法' },
    { id: '气血', name: '气血', kind: 'resource', max: 'self.根骨 * 10 + 50' },
  ];

  const s = createNewGame(b, { playerId: 'p1', playerName: '张三', seed: 1 });
  const p = s.players.p1!;
  expect(getStat(b, p, '攻击')).toBe(6 + 10 + 3);
  expect(getStatMax(b, p, '气血')).toBe(90);
});

test('未知属性、非资源取上限、未知变量与循环公式抛出清晰中文错误', () => {
  const b = miniWorld();
  const s = createNewGame(b, { playerId: 'p1', playerName: '张三', seed: 1 });
  const p = s.players.p1!;

  expect(() => getStat(b, p, '不存在')).toThrow(/不存在/);
  expect(() => getStatMax(b, p, '不存在')).toThrow(/不存在/);
  expect(() => getStatMax(b, p, '臂力')).toThrow(/资源/);
  expect(() => getStatMax(b, p, '攻击')).toThrow(/资源/);

  const badIdentBundle = miniWorld();
  badIdentBundle.manifest.stats.push({
    id: '破绽',
    name: '破绽',
    kind: 'derived',
    formula: '未知属性 + 1',
  });
  expect(() => getStat(badIdentBundle, p, '破绽')).toThrow(ExprEvalError);

  const cycleBundle = miniWorld();
  cycleBundle.manifest.stats.push(
    { id: '甲', name: '甲', kind: 'derived', formula: '乙 + 1' },
    { id: '乙', name: '乙', kind: 'derived', formula: '甲 + 1' },
  );
  expect(() => getStat(cycleBundle, p, '甲')).toThrow(/循环/);

  const resCycleBundle = miniWorld();
  resCycleBundle.manifest.stats.push({
    id: '真气',
    name: '真气',
    kind: 'resource',
    max: '真气 + 10',
  });
  expect(() => getStatMax(resCycleBundle, p, '真气')).toThrow(/循环/);

  // 负值乘以 0 倍率时不产生 -0
  const negZeroBundle = miniWorld();
  negZeroBundle.items['item.curse'] = {
    id: 'item.curse',
    name: '重枷',
    description: '沉重的木枷。',
    stackable: false,
    maxStack: 1,
    slot: 'body',
    modifiers: [{ stat: '身法', mul: -1 }],
    consumable: false,
    value: 0,
    tags: [],
  };
  const q2 = structuredClone(p);
  q2.stats['身法'] = -5;
  q2.equipment.body = 'item.curse';
  expect(Object.is(getStat(negZeroBundle, q2, '身法'), 0)).toBe(true);
});

test('通用属性支持 min/maxValue 上下限钳制与 getStatBreakdown 来源拆解', () => {
  const b = miniWorld();
  b.manifest.stats.push({
    id: '暴击',
    name: '暴击',
    kind: 'derived',
    formula: '身法 * 30',
    format: 'percent',
    min: 5,
    maxValue: 95,
  });
  b.items['item.ring'] = {
    id: 'item.ring',
    name: '锐目戒',
    description: '提升敏锐度。',
    stackable: false,
    maxStack: 1,
    slot: 'body',
    modifiers: [{ stat: '暴击', add: 20 }],
    consumable: false,
    value: 0,
    tags: [],
  };

  const s = createNewGame(b, { playerId: 'p1', playerName: '张三', seed: 1 });
  const p = structuredClone(s.players.p1!);
  p.stats['身法'] = 4; // 4 * 30 = 120 -> 钳制到 maxValue 95
  expect(getStat(b, p, '暴击')).toBe(95);

  p.stats['身法'] = 0; // 0 * 30 = 0 -> 钳制到 min 5
  expect(getStat(b, p, '暴击')).toBe(5);

  p.stats['身法'] = 1; // 基础 30
  p.equipment.weapon = 'item.sword';
  p.equipment.body = 'item.ring';
  const sources = collectModifierSources(b, p);
  expect(sources.some((src) => src.sourceName === '锐目戒' && src.stat === '暴击')).toBe(
    true,
  );

  const critBreak = getStatBreakdown(b, p, '暴击');
  expect(critBreak.baseValue).toBe(30);
  expect(critBreak.finalValue).toBe(50);
  expect(critBreak.bonusValue).toBe(20);
  expect(critBreak.sources).toHaveLength(1);
  expect(critBreak.sources[0]?.sourceKind).toBe('equipment');
});
