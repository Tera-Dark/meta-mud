import {
  Engine,
  createNewGame,
  loadSave,
  serializeSave,
  type Command,
} from '../src';
import { miniWorld } from './fixtures/miniWorld';
import { testPlugin } from './fixtures/testPlugin';

function createDeterministicEngine(seed: number) {
  const bundle = miniWorld();
  const state = createNewGame(bundle, {
    playerId: 'p1',
    playerName: '张三',
    seed,
  });
  const engine = new Engine(bundle, state, {
    plugins: [testPlugin],
    debug: true,
  });
  return { bundle, engine };
}

test('相同种子（seed 7）下两个引擎执行同一指令序列（含 if+chance）状态完全确定一致', () => {
  const { engine: engineA } = createDeterministicEngine(7);
  const { engine: engineB } = createDeterministicEngine(7);

  const commands: Command[] = [
    { type: 'look', playerId: 'p1' },
    { type: 'move', playerId: 'p1', dir: '北' },
    { type: 'take', playerId: 'p1', item: 'item.sword' },
    { type: 'equip', playerId: 'p1', item: 'item.sword' },
    { type: 'move', playerId: 'p1', dir: '南' },
    {
      type: 'test.run',
      playerId: 'p1',
      effects: [{ type: 'setStat', stat: '气血', value: 45 }],
    },
    { type: 'use', playerId: 'p1', item: 'item.pill' },
    { type: 'tick', ticks: 60 },
    {
      type: 'test.run',
      playerId: 'p1',
      effects: [
        {
          type: 'if',
          cond: { type: 'chance', p: 0.5 },
          then: [
            { type: 'addStat', stat: '银两', amount: 15 },
            { type: 'text', text: '路边拾得十五两银子。' },
          ],
          else: [{ type: 'text', text: '四处逛了逛，毫无收获。' }],
        },
      ],
    },
    {
      type: 'test.run',
      playerId: 'p1',
      effects: [
        {
          type: 'if',
          cond: { type: 'chance', p: 0.3 },
          then: [{ type: 'setFlag', flag: 'lucky_event', value: true }],
          else: [{ type: 'setFlag', flag: 'lucky_event', value: false }],
        },
        {
          type: 'if',
          cond: { type: 'chance', p: 0.7 },
          then: [{ type: 'addStat', stat: '气血', amount: -5 }],
        },
      ],
    },
    { type: 'unequip', playerId: 'p1', slot: 'weapon' },
    { type: 'drop', playerId: 'p1', item: 'item.sword' },
    { type: 'tick', ticks: 30 },
    {
      type: 'test.run',
      playerId: 'p1',
      effects: [
        {
          type: 'if',
          cond: { type: 'chance', p: 0.5 },
          then: [{ type: 'addStat', stat: '银两', amount: 1 }],
          else: [{ type: 'addStat', stat: '银两', amount: 2 }],
        },
      ],
    },
  ];

  for (const cmd of commands) {
    const resA = engineA.dispatch(cmd);
    const resB = engineB.dispatch(cmd);
    expect(resA).toEqual(resB);
  }

  expect(engineA.state.rng).not.toBe(7);
  expect(JSON.stringify(engineA.state)).toBe(JSON.stringify(engineB.state));
});

test('存档读档后继续执行含 chance 指令仍保持确定性一致', () => {
  const { bundle, engine: continuous } = createDeterministicEngine(7);

  const beforeSave: Command[] = [
    { type: 'move', playerId: 'p1', dir: '北' },
    { type: 'take', playerId: 'p1', item: 'item.sword' },
    {
      type: 'test.run',
      playerId: 'p1',
      effects: [
        {
          type: 'if',
          cond: { type: 'chance', p: 0.5 },
          then: [{ type: 'text', text: '命中分支 A' }],
          else: [{ type: 'text', text: '命中分支 B' }],
        },
      ],
    },
  ];

  for (const cmd of beforeSave) {
    continuous.dispatch(cmd);
  }

  const savedJson = serializeSave(continuous.state, { savedAt: 999 });
  const reloadedState = loadSave(savedJson, bundle).state;
  const resumed = new Engine(bundle, reloadedState, {
    plugins: [testPlugin],
    debug: true,
  });

  const afterLoad: Command[] = [
    { type: 'equip', playerId: 'p1', item: 'item.sword' },
    { type: 'tick', ticks: 15 },
    {
      type: 'test.run',
      playerId: 'p1',
      effects: [
        {
          type: 'if',
          cond: { type: 'chance', p: 0.5 },
          then: [{ type: 'addStat', stat: '银两', amount: 10 }],
          else: [{ type: 'addStat', stat: '银两', amount: 5 }],
        },
      ],
    },
  ];

  for (const cmd of afterLoad) {
    expect(resumed.dispatch(cmd)).toEqual(continuous.dispatch(cmd));
  }

  expect(JSON.stringify(resumed.state)).toBe(JSON.stringify(continuous.state));
});
