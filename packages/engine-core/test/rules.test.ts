import {
  Engine,
  ExprEvalError,
  addToStacks,
  countItem,
  createNewGame,
  getStat,
  removeFromStacks,
  type Command,
  type Effect,
} from '../src';
import { miniWorld } from './fixtures/miniWorld';
import { testPlugin } from './fixtures/testPlugin';

function createTestEngine(seed = 1) {
  const bundle = miniWorld();
  const state = createNewGame(bundle, {
    playerId: 'p1',
    playerName: '张三',
    seed,
  });
  const engine = new Engine(bundle, state, { plugins: [testPlugin] });
  return { bundle, state, engine };
}

function runEffects(engine: Engine, effects: Effect[]) {
  return engine.dispatch({
    type: 'test.run',
    playerId: 'p1',
    effects,
  } as Command);
}

test('giveItem 可堆叠合并与超过上限分堆', () => {
  const { state, engine } = createTestEngine();

  // 已有 2 个 pill，再给 2 -> 合并为 4
  const r1 = runEffects(engine, [
    { type: 'giveItem', item: 'item.pill', count: 2 },
  ]);
  expect(r1.ok).toBe(true);
  expect(state.players.p1!.inventory).toEqual([
    { item: 'item.pill', count: 4 },
  ]);

  // 重置回初始 2 个再测试给 200 -> [99, 99, 4]
  const { state: s2, engine: e2 } = createTestEngine();
  runEffects(e2, [{ type: 'giveItem', item: 'item.pill', count: 200 }]);
  expect(s2.players.p1!.inventory).toEqual([
    { item: 'item.pill', count: 99 },
    { item: 'item.pill', count: 99 },
    { item: 'item.pill', count: 4 },
  ]);
});

test('giveItem 不可堆叠物品分成多个独立堆', () => {
  const { state, engine } = createTestEngine();
  runEffects(engine, [{ type: 'giveItem', item: 'item.key', count: 2 }]);

  const keys = state.players.p1!.inventory.filter(
    (stack) => stack.item === 'item.key',
  );
  expect(keys).toEqual([
    { item: 'item.key', count: 1 },
    { item: 'item.key', count: 1 },
  ]);
});

test('takeItem 超量只扣除实际数量，0 时不产生事件', () => {
  const { state, engine } = createTestEngine();

  const r1 = runEffects(engine, [
    { type: 'takeItem', item: 'item.pill', count: 5 },
  ]);
  expect(r1).toEqual({
    ok: true,
    events: [
      { type: 'itemRemoved', playerId: 'p1', item: 'item.pill', count: 2 },
    ],
  });
  expect(state.players.p1!.inventory).toEqual([]);

  // 已经没有 pill 再扣 5 -> 不发射事件
  const r2 = runEffects(engine, [
    { type: 'takeItem', item: 'item.pill', count: 5 },
  ]);
  expect(r2).toEqual({ ok: true, events: [] });
});

test('inventory 辅助函数 addToStacks / removeFromStacks / countItem', () => {
  const bundle = miniWorld();
  const stacks = [{ item: 'item.pill', count: 2 }];
  expect(countItem(stacks, 'item.pill')).toBe(2);

  addToStacks(stacks, bundle.items['item.pill']!, 200);
  expect(countItem(stacks, 'item.pill')).toBe(202);
  expect(stacks.map((s) => s.count)).toEqual([99, 99, 4]);

  const removed = removeFromStacks(stacks, 'item.pill', 100);
  expect(removed).toBe(100);
  expect(countItem(stacks, 'item.pill')).toBe(102);
});

test('addStat 资源夹在 [0, 上限]，setStat 写入原始值', () => {
  const { bundle, state, engine } = createTestEngine();
  const player = state.players.p1!;

  runEffects(engine, [{ type: 'addStat', stat: '气血', amount: -1000 }]);
  expect(player.stats['气血']).toBe(0);
  expect(getStat(bundle, player, '气血')).toBe(0);

  runEffects(engine, [{ type: 'addStat', stat: '气血', amount: 1000 }]);
  expect(player.stats['气血']).toBe(90);
  expect(getStat(bundle, player, '气血')).toBe(90);

  runEffects(engine, [{ type: 'setStat', stat: '气血', value: 10 }]);
  expect(player.stats['气血']).toBe(10);

  // 基础属性有装备加成时，addStat 仅累加裸基础值
  player.equipment.weapon = 'item.sword'; // 臂力 +2 -> 总 7，裸 5
  runEffects(engine, [{ type: 'addStat', stat: '臂力', amount: 1 }]);
  expect(player.stats['臂力']).toBe(6);
  expect(getStat(bundle, player, '臂力')).toBe(8);
});

test('setFlag 按 manifest.globalFlags 自动区分世界与玩家作用域', () => {
  const { state, engine } = createTestEngine();

  runEffects(engine, [
    { type: 'setFlag', flag: 'town_alarm' },
    { type: 'setFlag', flag: 'met' },
  ]);

  expect(state.world.flags.town_alarm).toBe(true);
  expect(state.players.p1!.flags.town_alarm).toBeUndefined();
  expect(state.players.p1!.flags.met).toBe(true);
  expect(state.world.flags.met).toBeUndefined();
});

test('moveTo 仅在首次访问时发出 roomVisited 且不写日志', () => {
  const { state, engine } = createTestEngine();

  const r1 = runEffects(engine, [{ type: 'moveTo', room: 'room.inn' }]);
  expect(r1).toEqual({
    ok: true,
    events: [
      {
        type: 'playerMoved',
        playerId: 'p1',
        from: 'room.square',
        to: 'room.inn',
      },
      { type: 'roomVisited', playerId: 'p1', room: 'room.inn' },
    ],
  });
  expect(state.players.p1!.log).toEqual([]);

  runEffects(engine, [{ type: 'moveTo', room: 'room.square' }]);
  const r3 = runEffects(engine, [{ type: 'moveTo', room: 'room.inn' }]);
  expect(r3).toEqual({
    ok: true,
    events: [
      {
        type: 'playerMoved',
        playerId: 'p1',
        from: 'room.square',
        to: 'room.inn',
      },
    ],
  });
});

test('if 与 chance 同种子确定性一致', () => {
  const e1 = createTestEngine(42).engine;
  const e2 = createTestEngine(42).engine;

  const effect: Effect = {
    type: 'if',
    cond: { type: 'chance', p: 0.5 },
    then: [{ type: 'text', text: '中' }],
    else: [{ type: 'text', text: '未中' }],
  };

  const seq1 = Array.from({ length: 10 }, () => runEffects(e1, [effect]));
  const seq2 = Array.from({ length: 10 }, () => runEffects(e2, [effect]));
  expect(seq1).toEqual(seq2);

  // 极端概率 p=0 / p=1
  const { engine } = createTestEngine(42);
  expect(engine.checkCondition({ type: 'chance', p: 0 }, 'p1')).toBe(false);
  expect(engine.checkCondition({ type: 'chance', p: 1 }, 'p1')).toBe(true);
});

test('条件组合 all / any / not / flag', () => {
  const { engine } = createTestEngine();
  runEffects(engine, [{ type: 'setFlag', flag: 'a' }]);

  expect(
    engine.checkCondition(
      {
        type: 'all',
        conds: [
          { type: 'flag', flag: 'a' },
          { type: 'not', cond: { type: 'flag', flag: 'b' } },
        ],
      },
      'p1',
    ),
  ).toBe(true);

  expect(engine.checkCondition({ type: 'any', conds: [] }, 'p1')).toBe(false);
  expect(engine.checkCondition({ type: 'all', conds: [] }, 'p1')).toBe(true);

  runEffects(engine, [{ type: 'setFlag', flag: 'stage', value: 'mid' }]);
  expect(
    engine.checkCondition(
      { type: 'flag', flag: 'stage', equals: 'mid' },
      'p1',
    ),
  ).toBe(true);
  expect(
    engine.checkCondition(
      { type: 'flag', flag: 'stage', equals: 'end' },
      'p1',
    ),
  ).toBe(false);
});

test('hasItem 仅统计背包、stat 支持多边界、hour 与 inRoom 判定', () => {
  const { state, engine } = createTestEngine();
  const player = state.players.p1!;

  // 装备上的物品不算作 hasItem
  player.equipment.weapon = 'item.sword';
  expect(
    engine.checkCondition({ type: 'hasItem', item: 'item.sword', count: 1 }, 'p1'),
  ).toBe(false);
  expect(
    engine.checkCondition({ type: 'hasItem', item: 'item.pill', count: 2 }, 'p1'),
  ).toBe(true);

  // stat 多边界：当前 臂力 = 5 + 2 = 7
  expect(
    engine.checkCondition(
      { type: 'stat', stat: '臂力', gte: 5, lte: 10, eq: 7 },
      'p1',
    ),
  ).toBe(true);
  expect(
    engine.checkCondition(
      { type: 'stat', stat: '臂力', gte: 5, lte: 6 },
      'p1',
    ),
  ).toBe(false);

  // miniWorld 初始 tick=240 -> hourIndex=4
  expect(
    engine.checkCondition({ type: 'hour', hours: [3, 4, 5] }, 'p1'),
  ).toBe(true);
  expect(
    engine.checkCondition({ type: 'hour', hours: [0, 1] }, 'p1'),
  ).toBe(false);

  expect(
    engine.checkCondition({ type: 'inRoom', room: 'room.square' }, 'p1'),
  ).toBe(true);
  expect(
    engine.checkCondition({ type: 'inRoom', room: 'room.inn' }, 'p1'),
  ).toBe(false);
});

test('expr 条件支持 player.x、裸名属性、flag.x 与 time.hour / time.day', () => {
  const { engine } = createTestEngine();

  expect(
    engine.checkCondition(
      { type: 'expr', expr: 'player.臂力 >= 5 && flag.met == 0' },
      'p1',
    ),
  ).toBe(true);

  expect(
    engine.checkCondition(
      { type: 'expr', expr: '攻击 == 13 && time.day == 1 && time.hour == 4' },
      'p1',
    ),
  ).toBe(true);

  runEffects(engine, [
    { type: 'setFlag', flag: 'town_alarm', value: true },
    { type: 'setFlag', flag: 'quest_stage', value: 'started' },
    { type: 'setFlag', flag: 'disabled', value: false },
  ]);
  expect(
    engine.checkCondition(
      {
        type: 'expr',
        expr: 'flag.town_alarm == 1 && flag.quest_stage == 1 && flag.disabled == 0',
      },
      'p1',
    ),
  ).toBe(true);
});

test('未注册条件与未注册效果直接抛出错误', () => {
  const { engine } = createTestEngine();

  expect(() =>
    engine.checkCondition({ type: 'unknownCond' }, 'p1'),
  ).toThrow(/unknownCond/);

  expect(() =>
    runEffects(engine, [{ type: 'unknownEffect' }]),
  ).toThrow(/unknownEffect/);
});

test('派生属性不可直接修改、未知表达式变量抛错、if 缺省 else 与状态可 JSON 往返', () => {
  const { state, engine } = createTestEngine();

  expect(() =>
    runEffects(engine, [{ type: 'addStat', stat: '攻击', amount: 5 }]),
  ).toThrow(/派生属性/);

  expect(() =>
    runEffects(engine, [{ type: 'setStat', stat: '攻击', value: 5 }]),
  ).toThrow(/派生属性/);

  expect(() =>
    engine.checkCondition({ type: 'expr', expr: 'player.不存在 > 0' }, 'p1'),
  ).toThrow(ExprEvalError);

  const noElseRes = runEffects(engine, [
    {
      type: 'if',
      cond: { type: 'flag', flag: 'never_set' },
      then: [{ type: 'text', text: '不会触发' }],
    },
  ]);
  expect(noElseRes).toEqual({ ok: true, events: [] });

  runEffects(engine, [
    { type: 'setFlag', flag: 'town_alarm', value: true },
    { type: 'setFlag', flag: 'quest', value: 'step1' },
    { type: 'giveItem', item: 'item.key', count: 1 },
    { type: 'moveTo', room: 'room.inn' },
    { type: 'text', text: '进入客栈', style: 'important' },
  ]);
  expect(JSON.parse(JSON.stringify(state))).toEqual(state);
});
