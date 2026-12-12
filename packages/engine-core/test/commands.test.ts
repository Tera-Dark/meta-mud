import {
  Engine,
  builtinCommands,
  createNewGame,
  getPlayerView,
  getRoomView,
  getStat,
  type Command,
} from '../src';
import { miniWorld } from './fixtures/miniWorld';
import { testPlugin } from './fixtures/testPlugin';

function setup(opts?: { debug?: boolean; seed?: number }) {
  const bundle = miniWorld();
  const state = createNewGame(bundle, {
    playerId: 'p1',
    playerName: '张三',
    seed: opts?.seed ?? 1,
  });
  const engine = new Engine(bundle, state, {
    plugins: [testPlugin],
    debug: opts?.debug,
  });
  return { bundle, state, engine };
}

test('builtinCommands 导出并默认注册到 Engine', () => {
  expect(typeof builtinCommands.look).toBe('function');
  expect(typeof builtinCommands.move).toBe('function');
  expect(typeof builtinCommands.examine).toBe('function');
  expect(typeof builtinCommands.take).toBe('function');
  expect(typeof builtinCommands.drop).toBe('function');
  expect(typeof builtinCommands.equip).toBe('function');
  expect(typeof builtinCommands.unequip).toBe('function');
  expect(typeof builtinCommands.use).toBe('function');
  expect(typeof builtinCommands.tick).toBe('function');
  expect(typeof builtinCommands['debug.goto']).toBe('function');
  expect(typeof builtinCommands['debug.give']).toBe('function');
  expect(typeof builtinCommands['debug.setFlag']).toBe('function');
});

test('look 记录房间名（important）与描述（normal）', () => {
  const { state, engine } = setup();
  const res = engine.dispatch({ type: 'look', playerId: 'p1' });

  expect(res.ok).toBe(true);
  expect(state.players.p1!.log).toEqual([
    { tick: 240, text: '【广场】', style: 'important' },
    { tick: 240, text: '小镇中央的青石广场。', style: 'normal' },
  ]);
});

test('move 成功移动、首次到达记录 roomVisited、无路与受阻处理', () => {
  const { state, engine } = setup();
  const player = state.players.p1!;

  // 向北走到客栈
  const north = engine.dispatch({ type: 'move', playerId: 'p1', dir: '北' });
  expect(north.ok).toBe(true);
  expect(player.room).toBe('room.inn');
  expect(player.visitedRooms['room.inn']).toBe(true);
  expect(player.log.at(-1)).toEqual({
    tick: 240,
    text: '你来到了客栈。',
    style: 'system',
  });
  expect(north.events.some((e) => e.type === 'roomVisited')).toBe(true);

  // 回到已访问过的广场，不再发射 roomVisited
  const south = engine.dispatch({ type: 'move', playerId: 'p1', dir: '南' });
  expect(south.ok).toBe(true);
  expect(player.room).toBe('room.square');
  expect(south.events.some((e) => e.type === 'roomVisited')).toBe(false);

  // 无钥匙向东：成功但不移动，记录 blockedText
  const east = engine.dispatch({ type: 'move', playerId: 'p1', dir: '东' });
  expect(east.ok).toBe(true);
  expect(player.room).toBe('room.square');
  expect(player.log.at(-1)).toEqual({
    tick: 240,
    text: '城门紧锁。',
    style: 'system',
  });

  // 未设 requires 的 blockedText 时回退默认提示
  const { bundle: b2, state: s2, engine: e2 } = setup();
  b2.rooms['room.square']!.exits.push({
    dir: '西',
    to: 'room.gate',
    requires: { type: 'flag', flag: 'west_open' },
  });
  const west = e2.dispatch({ type: 'move', playerId: 'p1', dir: '西' });
  expect(west.ok).toBe(true);
  expect(s2.players.p1!.room).toBe('room.square');
  expect(s2.players.p1!.log.at(-1)).toEqual({
    tick: 240,
    text: '此路不通。',
    style: 'system',
  });

  // 未设 cellar_found 时“下”不可见且拒绝
  const down = engine.dispatch({ type: 'move', playerId: 'p1', dir: '下' });
  expect(down).toEqual({
    ok: false,
    error: '这个方向没有路。',
    events: [],
  });
  expect(
    getRoomView(engine, 'p1').exits.some((ex) => ex.dir === '下'),
  ).toBe(false);
});

test('debug.setFlag 后可见隐藏出口并可移动，非 debug 模式拒绝 debug 指令', () => {
  const normal = setup({ debug: false });
  expect(
    normal.engine.dispatch({
      type: 'debug.goto',
      playerId: 'p1',
      room: 'room.inn',
    }),
  ).toEqual({
    ok: false,
    error: '调试指令未开启。',
    events: [],
  });
  expect(
    normal.engine.dispatch({
      type: 'debug.give',
      playerId: 'p1',
      item: 'item.key',
    }),
  ).toEqual({
    ok: false,
    error: '调试指令未开启。',
    events: [],
  });
  expect(
    normal.engine.dispatch({
      type: 'debug.setFlag',
      playerId: 'p1',
      flag: 'cellar_found',
    }),
  ).toEqual({
    ok: false,
    error: '调试指令未开启。',
    events: [],
  });

  const dbg = setup({ debug: true });
  const setRes = dbg.engine.dispatch({
    type: 'debug.setFlag',
    playerId: 'p1',
    flag: 'cellar_found',
  });
  expect(setRes.ok).toBe(true);
  expect(
    getRoomView(dbg.engine, 'p1').exits.some((ex) => ex.dir === '下'),
  ).toBe(true);

  const down = dbg.engine.dispatch({ type: 'move', playerId: 'p1', dir: '下' });
  expect(down.ok).toBe(true);
  expect(dbg.state.players.p1!.room).toBe('room.cellar');

  const gotoRes = dbg.engine.dispatch({
    type: 'debug.goto',
    playerId: 'p1',
    room: 'room.inn',
  });
  expect(gotoRes.ok).toBe(true);
  expect(dbg.state.players.p1!.room).toBe('room.inn');
});

test('take 与 drop：默认拾起/丢下全部、指定数量、数量 1 省略 ×1 与不存在拒绝', () => {
  const { state, engine } = setup();
  const player = state.players.p1!;

  engine.dispatch({ type: 'move', playerId: 'p1', dir: '北' });

  // 在客栈拿取木剑
  const take1 = engine.dispatch({
    type: 'take',
    playerId: 'p1',
    item: 'item.sword',
  });
  expect(take1.ok).toBe(true);
  expect(player.inventory.some((s) => s.item === 'item.sword')).toBe(true);
  expect(state.world.roomItems['room.inn']).toEqual([]);
  expect(player.log.at(-1)!.text).toBe('你拾起了木剑。');

  // 地上没有了再拿 -> 拒绝
  const take2 = engine.dispatch({
    type: 'take',
    playerId: 'p1',
    item: 'item.sword',
  });
  expect(take2).toEqual({
    ok: false,
    error: '这里没有这件东西。',
    events: [],
  });

  // 回到广场丢下全部金创药（2 个）
  engine.dispatch({ type: 'move', playerId: 'p1', dir: '南' });
  const dropRes = engine.dispatch({
    type: 'drop',
    playerId: 'p1',
    item: 'item.pill',
  });
  expect(dropRes.ok).toBe(true);
  expect(state.world.roomItems['room.square']).toEqual([
    { item: 'item.pill', count: 2 },
  ]);
  expect(player.inventory.some((s) => s.item === 'item.pill')).toBe(false);

  // 身上没有再丢 -> 拒绝
  expect(
    engine.dispatch({ type: 'drop', playerId: 'p1', item: 'item.pill' }),
  ).toEqual({
    ok: false,
    error: '你身上没有这件东西。',
    events: [],
  });

  // 拾起多个物品时日志带 ×数
  const takePills = engine.dispatch({
    type: 'take',
    playerId: 'p1',
    item: 'item.pill',
  });
  expect(takePills.ok).toBe(true);
  expect(player.log.at(-1)!.text).toBe('你拾起了金创药×2。');

  // 指定数量丢下 1 个
  const dropOne = engine.dispatch({
    type: 'drop',
    playerId: 'p1',
    item: 'item.pill',
    count: 1,
  });
  expect(dropOne.ok).toBe(true);
  expect(player.inventory.find((s) => s.item === 'item.pill')?.count).toBe(1);
  expect(state.world.roomItems['room.square']).toEqual([
    { item: 'item.pill', count: 1 },
  ]);
});

test('equip 与 unequip：属性生效、替换旧装备先卸下再装备、异常情况拒绝', () => {
  const { bundle, state, engine } = setup({ debug: true });
  const player = state.players.p1!;

  // 增加一把铁剑用于测试替换旧装备
  bundle.items['item.iron_sword'] = {
    id: 'item.iron_sword',
    name: '铁剑',
    description: '一柄锋利的铁剑。',
    stackable: false,
    maxStack: 1,
    slot: 'weapon',
    modifiers: [{ stat: '臂力', add: 4 }],
    consumable: false,
    value: 0,
    tags: [],
  };

  // 不在背包不能装备
  expect(
    engine.dispatch({ type: 'equip', playerId: 'p1', item: 'item.sword' }),
  ).toEqual({
    ok: false,
    error: '你身上没有这件东西。',
    events: [],
  });

  // 不可装备物品
  expect(
    engine.dispatch({ type: 'equip', playerId: 'p1', item: 'item.pill' }),
  ).toEqual({
    ok: false,
    error: '这件东西无法装备。',
    events: [],
  });

  // 去客栈拾起木剑并装备
  engine.dispatch({ type: 'move', playerId: 'p1', dir: '北' });
  engine.dispatch({ type: 'take', playerId: 'p1', item: 'item.sword' });
  const eq1 = engine.dispatch({
    type: 'equip',
    playerId: 'p1',
    item: 'item.sword',
  });
  expect(eq1.ok).toBe(true);
  expect(player.equipment.weapon).toBe('item.sword');
  expect(player.inventory.some((s) => s.item === 'item.sword')).toBe(false);
  expect(getStat(bundle, player, '攻击')).toBeCloseTo(18.7);
  expect(player.log.at(-1)!.text).toBe('你装备了木剑。');

  // 替换装备时先 unequipped 旧物再 equipped 新物
  engine.dispatch({
    type: 'debug.give',
    playerId: 'p1',
    item: 'item.iron_sword',
  });
  const eq2 = engine.dispatch({
    type: 'equip',
    playerId: 'p1',
    item: 'item.iron_sword',
  });
  expect(eq2.ok).toBe(true);
  expect(player.equipment.weapon).toBe('item.iron_sword');
  expect(player.inventory.some((s) => s.item === 'item.sword')).toBe(true);
  expect(eq2.events.map((e) => e.type)).toEqual([
    'unequipped',
    'equipped',
    'log',
  ]);

  // 卸下并确认空槽再卸下会拒绝
  const unq = engine.dispatch({
    type: 'unequip',
    playerId: 'p1',
    slot: 'weapon',
  });
  expect(unq.ok).toBe(true);
  expect(player.equipment.weapon).toBeNull();
  expect(player.inventory.some((s) => s.item === 'item.iron_sword')).toBe(true);

  expect(
    engine.dispatch({ type: 'unequip', playerId: 'p1', slot: 'weapon' }),
  ).toEqual({
    ok: false,
    error: '该部位没有装备。',
    events: [],
  });
});

test('use：消耗品先扣 1 个再执行效果、不可使用或不在背包均拒绝', () => {
  const { bundle, state, engine } = setup({ debug: true });
  const player = state.players.p1!;

  // 先用 test.run 把气血设为 10
  const setHp = engine.dispatch({
    type: 'test.run',
    playerId: 'p1',
    effects: [{ type: 'setStat', stat: '气血', value: 10 }],
  } as Command);
  expect(setHp.ok).toBe(true);

  // 使用金创药 -> 气血 40，pill 剩 1
  const usePill = engine.dispatch({
    type: 'use',
    playerId: 'p1',
    item: 'item.pill',
  });
  expect(usePill.ok).toBe(true);
  expect(getStat(bundle, player, '气血')).toBe(40);
  expect(player.inventory.find((s) => s.item === 'item.pill')?.count).toBe(1);
  // 确认先扣物品再执行 use 效果
  expect(usePill.events[0]).toEqual({
    type: 'itemRemoved',
    playerId: 'p1',
    item: 'item.pill',
    count: 1,
  });

  // 给铜钥匙后尝试 use -> 拒绝
  engine.dispatch({ type: 'debug.give', playerId: 'p1', item: 'item.key' });
  expect(
    engine.dispatch({ type: 'use', playerId: 'p1', item: 'item.key' }),
  ).toEqual({
    ok: false,
    error: '这件东西无法使用。',
    events: [],
  });

  // 不在背包 -> 拒绝
  expect(
    engine.dispatch({ type: 'use', playerId: 'p1', item: 'item.sword' }),
  ).toEqual({
    ok: false,
    error: '你身上没有这件东西。',
    events: [],
  });

  // 非消耗品使用后保留在背包
  bundle.items['item.bell'] = {
    id: 'item.bell',
    name: '铜铃',
    description: '清脆的铜铃。',
    stackable: false,
    maxStack: 1,
    modifiers: [],
    use: [{ type: 'text', text: '叮铃一声响。' }],
    consumable: false,
    value: 0,
    tags: [],
  };
  engine.dispatch({ type: 'debug.give', playerId: 'p1', item: 'item.bell' });
  const useBell = engine.dispatch({
    type: 'use',
    playerId: 'p1',
    item: 'item.bell',
  });
  expect(useBell.ok).toBe(true);
  expect(player.inventory.some((s) => s.item === 'item.bell')).toBe(true);
  expect(player.log.at(-1)!.text).toBe('叮铃一声响。');
});

test('examine 支持本房间 NPC、地上物品、背包与已装备物品，其它拒绝', () => {
  const { state, engine } = setup();
  const player = state.players.p1!;

  // 在广场 examine npc.waiter -> 拒绝
  expect(
    engine.dispatch({ type: 'examine', playerId: 'p1', target: 'npc.waiter' }),
  ).toEqual({
    ok: false,
    error: '这里没有这个目标。',
    events: [],
  });

  // 在广场 examine 背包物品 item.pill
  const exBag = engine.dispatch({
    type: 'examine',
    playerId: 'p1',
    target: 'item.pill',
  });
  expect(exBag.ok).toBe(true);
  expect(player.log.at(-1)!.text).toBe('常见的疗伤药丸。');

  // 去客栈 examine npc.waiter 与地上 item.sword
  engine.dispatch({ type: 'move', playerId: 'p1', dir: '北' });
  const exNpc = engine.dispatch({
    type: 'examine',
    playerId: 'p1',
    target: 'npc.waiter',
  });
  expect(exNpc.ok).toBe(true);
  expect(player.log.at(-1)!.text).toBe('勤快麻利的客栈店小二。');

  const exGround = engine.dispatch({
    type: 'examine',
    playerId: 'p1',
    target: 'item.sword',
  });
  expect(exGround.ok).toBe(true);
  expect(player.log.at(-1)!.text).toBe('一柄普通的木剑。');

  // 拾起并装备木剑后仍可 examine
  engine.dispatch({ type: 'take', playerId: 'p1', item: 'item.sword' });
  engine.dispatch({ type: 'equip', playerId: 'p1', item: 'item.sword' });
  const exEquipped = engine.dispatch({
    type: 'examine',
    playerId: 'p1',
    target: 'item.sword',
  });
  expect(exEquipped.ok).toBe(true);
  expect(player.log.at(-1)!.text).toBe('一柄普通的木剑。');
});

test('tick 推进时间：O(1) 仅发射 1 个事件且无效参数拒绝', () => {
  const { state, engine } = setup();

  // 无效 ticks 拒绝
  for (const bad of [0, -10, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    expect(engine.dispatch({ type: 'tick', ticks: bad })).toEqual({
      ok: false,
      error: '时间参数无效。',
      events: [],
    });
  }

  // tick 60 -> world.tick === 300, 时辰 '巳'
  const r60 = engine.dispatch({ type: 'tick', ticks: 60 });
  expect(r60).toEqual({
    ok: true,
    events: [{ type: 'timeAdvanced', ticks: 60 }],
  });
  expect(state.world.tick).toBe(300);
  expect(getPlayerView(engine, 'p1').time.hourName).toBe('巳');

  // tick 43200 -> 单事件，耗时 < 50ms，world.tick === 43440 (240 + 43200)
  const fresh = setup();
  const t0 = performance.now();
  const rLarge = fresh.engine.dispatch({ type: 'tick', ticks: 43200 });
  const elapsed = performance.now() - t0;

  expect(rLarge).toEqual({
    ok: true,
    events: [{ type: 'timeAdvanced', ticks: 43200 }],
  });
  expect(elapsed).toBeLessThan(50);
  expect(fresh.state.world.tick).toBe(43440);

  // 无玩家状态下 tick 同样可独立运行（不依赖玩家规则）
  fresh.state.players = {};
  const noPlayerTick = fresh.engine.dispatch({ type: 'tick', ticks: 10 });
  expect(noPlayerTick).toEqual({
    ok: true,
    events: [{ type: 'timeAdvanced', ticks: 10 }],
  });
  expect(fresh.state.world.tick).toBe(43450);
});

test('边界参数校验：非法 count、缺少 playerId 与全局标记调试设置', () => {
  const { state, engine } = setup({ debug: true });

  // 丢弃非法数量不改变状态
  expect(
    engine.dispatch({
      type: 'drop',
      playerId: 'p1',
      item: 'item.pill',
      count: 0,
    }),
  ).toEqual({ ok: false, error: '数量无效。', events: [] });
  expect(
    engine.dispatch({
      type: 'drop',
      playerId: 'p1',
      item: 'item.pill',
      count: 1.5,
    }),
  ).toEqual({ ok: false, error: '数量无效。', events: [] });

  // 缺省 playerId 的玩家指令安全拒绝而非抛异常
  expect(engine.dispatch({ type: 'look' } as Command)).toEqual({
    ok: false,
    error: '玩家不存在：',
    events: [],
  });

  // debug.setFlag 支持全局标记与显式 false/数值
  const flagRes = engine.dispatch({
    type: 'debug.setFlag',
    playerId: 'p1',
    flag: 'town_alarm',
    value: false,
  });
  expect(flagRes.ok).toBe(true);
  expect(state.world.flags.town_alarm).toBe(false);
});
