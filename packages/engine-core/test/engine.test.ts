import {
  Engine,
  LOG_LIMIT,
  applyEvent,
  createNewGame,
  type Command,
  type Effect,
  type EnginePlugin,
  type GameEvent,
} from '../src';
import { miniWorld } from './fixtures/miniWorld';
import { testPlugin } from './fixtures/testPlugin';

function setupEngine(opts?: { plugins?: EnginePlugin[]; debug?: boolean }) {
  const bundle = miniWorld();
  const state = createNewGame(bundle, {
    playerId: 'p1',
    playerName: '张三',
    seed: 1,
  });
  const engine = new Engine(bundle, state, {
    plugins: [testPlugin, ...(opts?.plugins ?? [])],
    debug: opts?.debug,
  });
  return { bundle, state, engine };
}

test('订阅通知、取消订阅与拒绝不通知', () => {
  const { engine, state } = setupEngine();
  const calls: Array<{ events: GameEvent[]; tick: number }> = [];

  const unsub = engine.subscribe((events, nextState) => {
    calls.push({ events, tick: nextState.world.tick });
  });

  const okRes = engine.dispatch({
    type: 'test.run',
    playerId: 'p1',
    effects: [{ type: 'text', text: '测试日志' }],
  } as Command);

  expect(okRes.ok).toBe(true);
  expect(calls).toHaveLength(1);
  expect(calls[0]!.events).toEqual([
    { type: 'log', playerId: 'p1', text: '测试日志', style: 'normal' },
  ]);
  expect(calls[0]!.tick).toBe(state.world.tick);

  // 拒绝时不通知订阅者
  const rejectRes = engine.dispatch({ type: 'nope' });
  expect(rejectRes.ok).toBe(false);
  expect(calls).toHaveLength(1);

  // 取消订阅后不再收到通知
  unsub();
  engine.dispatch({
    type: 'test.run',
    playerId: 'p1',
    effects: [{ type: 'text', text: '第二条' }],
  } as Command);
  expect(calls).toHaveLength(1);
});

test('未知指令与玩家不存在拒绝且不改变状态', () => {
  const { engine, state } = setupEngine();
  const snapshotBefore = JSON.stringify(state);

  const r1 = engine.dispatch({ type: 'nope' });
  expect(r1).toEqual({
    ok: false,
    error: '未知指令：nope',
    events: [],
  });

  const r2 = engine.dispatch({
    type: 'test.run',
    playerId: 'ghost',
    effects: [],
  } as Command);
  expect(r2).toEqual({
    ok: false,
    error: '玩家不存在：ghost',
    events: [],
  });

  // 原型链上的属性名不应误匹配
  const r3 = engine.dispatch({ type: 'toString' });
  expect(r3).toEqual({
    ok: false,
    error: '未知指令：toString',
    events: [],
  });

  const r4 = engine.dispatch({
    type: 'test.run',
    playerId: '__proto__',
    effects: [],
  } as Command);
  expect(r4).toEqual({
    ok: false,
    error: '玩家不存在：__proto__',
    events: [],
  });

  expect(JSON.stringify(state)).toBe(snapshotBefore);
});

test('处理器先 emit 后返回拒绝字符串时抛出开发错误', () => {
  const badPlugin: EnginePlugin = {
    name: 'bad-plugin',
    commands: {
      'bad.cmd'(_cmd, ctx) {
        ctx.emit({
          type: 'log',
          playerId: ctx.playerId,
          text: '中途写入',
          style: 'normal',
        });
        return '中途反悔';
      },
    },
  };

  const { engine } = setupEngine({ plugins: [badPlugin] });
  expect(() =>
    engine.dispatch({ type: 'bad.cmd', playerId: 'p1' }),
  ).toThrow();
});

test('监听器抛出的异常不被吞掉', () => {
  const { engine } = setupEngine();
  engine.subscribe(() => {
    throw new Error('监听器爆炸');
  });

  expect(() =>
    engine.dispatch({
      type: 'test.run',
      playerId: 'p1',
      effects: [{ type: 'text', text: '触发监听' }],
    } as Command),
  ).toThrow('监听器爆炸');
});

test('日志上限保留最后 200 条', () => {
  const { engine, state } = setupEngine();
  const effects: Effect[] = [];
  for (let i = 1; i <= 250; i++) {
    effects.push({ type: 'text', text: `第 ${i} 条` });
  }

  const res = engine.dispatch({
    type: 'test.run',
    playerId: 'p1',
    effects,
  } as Command);

  expect(res.ok).toBe(true);
  const log = state.players.p1!.log;
  expect(log).toHaveLength(LOG_LIMIT);
  expect(log[0]!.text).toBe('第 51 条');
  expect(log[log.length - 1]!.text).toBe('第 250 条');
});

test('emit 立即修改状态使后续效果立即可见', () => {
  const { engine, state } = setupEngine();
  const res = engine.dispatch({
    type: 'test.run',
    playerId: 'p1',
    effects: [
      { type: 'giveItem', item: 'item.key', count: 1 },
      {
        type: 'if',
        cond: { type: 'hasItem', item: 'item.key', count: 1 },
        then: [{ type: 'setFlag', flag: 'got_key' }],
      },
    ],
  } as Command);

  expect(res.ok).toBe(true);
  expect(state.players.p1!.flags.got_key).toBe(true);
});

test('applyEvent 覆盖各类事件原地修改', () => {
  const bundle = miniWorld();
  const state = createNewGame(bundle, {
    playerId: 'p1',
    playerName: '张三',
    seed: 1,
  });
  const player = state.players.p1!;

  applyEvent(state, bundle, { type: 'timeAdvanced', ticks: 60 });
  expect(state.world.tick).toBe(300);

  applyEvent(state, bundle, {
    type: 'roomItemAdded',
    room: 'room.square',
    item: 'item.pill',
    count: 3,
  });
  expect(state.world.roomItems['room.square']).toEqual([
    { item: 'item.pill', count: 3 },
  ]);

  applyEvent(state, bundle, {
    type: 'roomItemRemoved',
    room: 'room.square',
    item: 'item.pill',
    count: 2,
  });
  expect(state.world.roomItems['room.square']).toEqual([
    { item: 'item.pill', count: 1 },
  ]);

  applyEvent(state, bundle, {
    type: 'itemAdded',
    playerId: 'p1',
    item: 'item.sword',
    count: 1,
  });
  applyEvent(state, bundle, {
    type: 'equipped',
    playerId: 'p1',
    slot: 'weapon',
    item: 'item.sword',
  });
  expect(player.equipment.weapon).toBe('item.sword');
  expect(player.inventory.some((s) => s.item === 'item.sword')).toBe(false);

  applyEvent(state, bundle, {
    type: 'unequipped',
    playerId: 'p1',
    slot: 'weapon',
    item: 'item.sword',
  });
  expect(player.equipment.weapon).toBeNull();
  expect(player.inventory.some((s) => s.item === 'item.sword')).toBe(true);

  applyEvent(state, bundle, {
    type: 'playerMoved',
    playerId: 'p1',
    from: 'room.square',
    to: 'room.inn',
  });
  applyEvent(state, bundle, {
    type: 'roomVisited',
    playerId: 'p1',
    room: 'room.inn',
  });
  expect(player.room).toBe('room.inn');
  expect(player.visitedRooms['room.inn']).toBe(true);

  applyEvent(state, bundle, {
    type: 'statSet',
    playerId: 'p1',
    stat: '气血',
    value: 55,
  });
  expect(player.stats['气血']).toBe(55);

  applyEvent(state, bundle, {
    type: 'flagSet',
    scope: 'world',
    flag: 'town_alarm',
    value: true,
  });
  expect(state.world.flags.town_alarm).toBe(true);
});

test('自定义插件可扩展条件、效果与指令（含 debug 标志与 checkCondition）', () => {
  const customPlugin: EnginePlugin = {
    name: 'custom',
    conditions: {
      isDebugMode(_params, ctx) {
        return ctx.state.world.flags.custom_ready === true;
      },
    },
    effects: {
      markReady(_params, ctx) {
        ctx.emit({
          type: 'flagSet',
          scope: 'world',
          flag: 'custom_ready',
          value: true,
        });
      },
    },
    commands: {
      'custom.ping'(cmd, ctx) {
        if (!ctx.debug) {
          return '需要调试模式';
        }
        ctx.run([{ type: 'markReady' }]);
        const note = 'note' in cmd ? cmd.note : undefined;
        ctx.emit({
          type: 'log',
          playerId: ctx.playerId,
          text: String(note ?? 'pong'),
          style: 'system',
        });
      },
    },
  };

  const nonDebug = setupEngine({ plugins: [customPlugin], debug: false });
  expect(
    nonDebug.engine.dispatch({ type: 'custom.ping', playerId: 'p1' }),
  ).toEqual({ ok: false, error: '需要调试模式', events: [] });

  const debugMode = setupEngine({ plugins: [customPlugin], debug: true });
  expect(
    debugMode.engine.checkCondition({ type: 'isDebugMode' }, 'p1'),
  ).toBe(false);
  const res = debugMode.engine.dispatch({
    type: 'custom.ping',
    playerId: 'p1',
    note: 'ok',
  });
  expect(res.ok).toBe(true);
  expect(
    debugMode.engine.checkCondition({ type: 'isDebugMode' }, 'p1'),
  ).toBe(true);
  expect(debugMode.state.players.p1!.log.at(-1)).toEqual({
    tick: 240,
    text: 'ok',
    style: 'system',
  });
});
