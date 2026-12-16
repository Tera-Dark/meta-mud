import {
  Engine,
  createNewGame,
  getPlayerView,
  getRoomView,
  type EnginePlugin,
} from '../src';
import { miniWorld } from './fixtures/miniWorld';

function setup(opts?: { plugins?: EnginePlugin[]; debug?: boolean; seed?: number }) {
  const bundle = miniWorld();
  const state = createNewGame(bundle, {
    playerId: 'p1',
    playerName: '张三',
    seed: opts?.seed ?? 1,
  });
  const engine = new Engine(bundle, state, {
    plugins: opts?.plugins,
    debug: opts?.debug,
  });
  return { bundle, state, engine };
}

test('getRoomView：默认解锁可见出口真实地名与 visited 标识；显式 fog 时隐藏未访出口', () => {
  const { bundle, state, engine } = setup({ debug: true });

  // 默认 mapReveal: 'all'：广场北(未踏足，但已显示真实名称「客栈」与 visited: false)、东(锁住「城门」)、下(不可见)
  const v1 = getRoomView({ bundle, state }, 'p1');
  expect(v1.id).toBe('room.square');
  expect(v1.name).toBe('广场');
  expect(v1.areaId).toBe('town');
  expect(v1.areaName).toBe('小镇');
  expect(v1.description).toBe('小镇中央的青石广场。');
  expect(v1.exits).toEqual([
    { dir: '北', to: 'room.inn', toName: '客栈', visited: false, hasItems: true },
    { dir: '东', to: 'room.gate', toName: '城门', visited: false, locked: true },
  ]);
  expect(v1.items).toEqual([]);
  expect(v1.npcs).toEqual([]);

  // 设置 cellar_found 后可见“下”，显式启用 fog 后未访出口不返回 toName
  engine.dispatch({
    type: 'debug.setFlag',
    playerId: 'p1',
    flag: 'cellar_found',
  });
  bundle.manifest.mapReveal = 'fog';
  const vFog = getRoomView({ bundle, state }, 'p1');
  expect(vFog.exits[0]!.toName).toBeUndefined();
  delete bundle.manifest.mapReveal;

  // 去客栈后再回来
  engine.dispatch({ type: 'move', playerId: 'p1', dir: '北' });
  const innView = getRoomView(engine, 'p1');
  expect(innView.items).toEqual([
    {
      item: 'item.sword',
      name: '木剑',
      count: 1,
      description: '一柄普通的木剑。',
      equippable: true,
      usable: false,
      modifiers: [
        { stat: '臂力', statName: '臂力', add: 2 },
        { stat: '攻击', statName: '攻击', mul: 0.1 },
      ],
      rarity: 'common',
    },
  ]);
  expect(innView.npcs).toEqual([
    {
      id: 'npc.waiter',
      name: '店小二',
      description: '勤快麻利的客栈店小二。',
      affinity: 0,
      affinityLabel: '陌生',
      hasDialogue: false,
      acceptsItems: false,
      actions: [],
      hasShop: false,
      shopItems: [],
      acceptsGifts: false,
      canSpar: false,
      canFight: false,
    },
  ]);
  expect(innView.exits).toEqual([
    { dir: '南', to: 'room.square', toName: '广场', visited: true },
  ]);

  engine.dispatch({ type: 'move', playerId: 'p1', dir: '南' });
  const v2 = getRoomView(engine, 'p1');
  expect(v2.exits).toEqual([
    { dir: '北', to: 'room.inn', toName: '客栈', visited: true, hasItems: true },
    { dir: '东', to: 'room.gate', toName: '城门', visited: false, locked: true },
    { dir: '下', to: 'room.cellar', toName: '地窖', visited: false },
  ]);
  expect(v2.exits[0]!.toName).toBe('客栈');
});

test('getRoomView 含 chance 条件的可见出口不推进真实 state.rng 且支持插件条件', () => {
  const plugin: EnginePlugin = {
    name: 'view-cond-plugin',
    conditions: {
      alwaysSecret() {
        return true;
      },
    },
  };

  const { bundle, state, engine } = setup({ plugins: [plugin], seed: 42 });
  bundle.rooms['room.square']!.exits.push(
    {
      dir: '密道1',
      to: 'room.cellar',
      visibleIf: { type: 'chance', p: 0.5 },
    },
    {
      dir: '密道2',
      to: 'room.gate',
      visibleIf: { type: 'alwaysSecret' },
    },
  );

  const rngBefore = state.rng;
  const view = getRoomView(engine, 'p1');
  expect(state.rng).toBe(rngBefore);
  expect(view.exits.some((e) => e.dir === '密道2')).toBe(true);

  // 用纯 { bundle, state } 仅含 chance 出口也同样不推进 rng
  const b2 = miniWorld();
  const s2 = createNewGame(b2, { playerId: 'p1', playerName: '张三', seed: 42 });
  b2.rooms['room.square']!.exits.push({
    dir: '密道',
    to: 'room.cellar',
    visibleIf: { type: 'chance', p: 0.5 },
  });
  const rngBefore2 = s2.rng;
  getRoomView({ bundle: b2, state: s2 }, 'p1');
  expect(s2.rng).toBe(rngBefore2);
});

test('getPlayerView：money、time、非 hidden 属性及 max、背包标记与装备槽', () => {
  const { bundle, state, engine } = setup();
  bundle.manifest.stats.push({
    id: '隐藏分',
    name: '隐藏分',
    kind: 'base',
    default: 99,
    hidden: true,
  });

  const pv1 = getPlayerView(engine, 'p1');
  expect(pv1.name).toBe('张三');
  expect(pv1.room).toBe('room.square');
  expect(pv1.money).toBe(100);
  expect(pv1.time).toEqual({ day: 1, hourIndex: 4, hourName: '辰' });
  expect(pv1.stats.some((s) => s.id === '隐藏分')).toBe(false);
  expect(pv1.stats.find((s) => s.id === '气血')).toEqual({
    id: '气血',
    name: '气血',
    kind: 'resource',
    value: 90,
    max: 90,
    group: 'vital',
    format: 'integer',
    baseValue: 90,
    bonusValue: 0,
    sources: [],
  });
  expect(pv1.stats.find((s) => s.id === '攻击')).toEqual({
    id: '攻击',
    name: '攻击',
    kind: 'derived',
    value: 13,
    group: 'combat',
    format: 'integer',
    baseValue: 13,
    bonusValue: 0,
    sources: [],
  });
  expect(pv1.inventory).toEqual([
    {
      item: 'item.pill',
      name: '金创药',
      count: 2,
      description: '常见的疗伤药丸。',
      equippable: false,
      usable: true,
      modifiers: [],
      tags: [],
      value: 0,
      category: 'consumable',
      rarity: 'common',
    },
  ]);
  expect(pv1.equipment).toEqual([
    { slot: 'weapon', slotName: '兵器' },
    { slot: 'body', slotName: '衣服' },
  ]);

  // 拿剑并装备后更新装备视图，且不设 currencyStat 时省略 money
  engine.dispatch({ type: 'move', playerId: 'p1', dir: '北' });
  engine.dispatch({ type: 'take', playerId: 'p1', item: 'item.sword' });
  const pvBag = getPlayerView(engine, 'p1');
  expect(pvBag.inventory.find((i) => i.item === 'item.sword')).toEqual({
    item: 'item.sword',
    name: '木剑',
    count: 1,
    description: '一柄普通的木剑。',
    equippable: true,
    usable: false,
    slotName: '兵器',
    modifiers: [
      { stat: '臂力', statName: '臂力', add: 2 },
      { stat: '攻击', statName: '攻击', mul: 0.1 },
    ],
    tags: [],
    value: 0,
    category: 'equipment',
    rarity: 'common',
  });

  engine.dispatch({ type: 'equip', playerId: 'p1', item: 'item.sword' });
  const pvEq = getPlayerView({ bundle, state }, 'p1');
  expect(pvEq.equipment).toEqual([
    {
      slot: 'weapon',
      slotName: '兵器',
      item: {
        id: 'item.sword',
        name: '木剑',
        description: '一柄普通的木剑。',
        modifiers: [
          { stat: '臂力', statName: '臂力', add: 2 },
          { stat: '攻击', statName: '攻击', mul: 0.1 },
        ],
        rarity: 'common',
      },
    },
    { slot: 'body', slotName: '衣服' },
  ]);

  // 去掉 currencyStat 后不返回 money 字段
  delete bundle.manifest.currencyStat;
  const pvNoMoney = getPlayerView({ bundle, state }, 'p1');
  expect('money' in pvNoMoney).toBe(false);
  expect(pvNoMoney.money).toBeUndefined();

  // 多堆同种不可堆叠物品在视图中合并计数
  const dbgEngine = new Engine(bundle, state, { debug: true });
  dbgEngine.dispatch({ type: 'debug.give', playerId: 'p1', item: 'item.key', count: 2 });
  const pvMerged = getPlayerView(dbgEngine, 'p1');
  expect(pvMerged.inventory.filter((i) => i.item === 'item.key')).toEqual([
    {
      item: 'item.key',
      name: '铜钥匙',
      count: 2,
      description: '一把铜制钥匙。',
      equippable: false,
      usable: false,
      modifiers: [],
      tags: [],
      value: 0,
      category: 'misc',
      rarity: 'common',
    },
  ]);

  // 世界配置了 rarities 且物品指定 rarity 时，视图附带 rarityName 与 rarityColor
  bundle.manifest.rarities = {
    rare: { name: '精品', color: '#2b5c8f' },
  };
  bundle.items['item.sword']!.rarity = 'rare';
  const pvRare = getPlayerView({ bundle, state }, 'p1');
  expect(pvRare.equipment[0]?.item).toMatchObject({
    id: 'item.sword',
    rarity: 'rare',
    rarityName: '精品',
    rarityColor: '#2b5c8f',
  });
});
