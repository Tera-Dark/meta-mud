import * as path from 'node:path';
import { Engine, createNewGame, getRoomView } from '@mud/engine-core';
import { compileWorld } from '../src/index';
import { readWorldDir } from '../src/node/index';

describe('试炼小镇世界包端到端测试', () => {
  test('编译无误并能走通拿剑、点折子、探地窖、取钥匙、出城门主流程', async () => {
    const worldDir = path.resolve(__dirname, '../../../worlds/sample-town');
    const files = await readWorldDir(worldDir);
    const compiled = compileWorld(files);

    expect(compiled.warnings).toEqual([]);
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) {
      throw new Error('编译失败');
    }

    const { bundle } = compiled;
    expect(bundle.manifest.id).toBe('sample-town');
    expect(bundle.manifest.name).toBe('试炼小镇');
    expect(bundle.manifest.theme?.colors).toBeDefined();
    expect(bundle.manifest.terms).toEqual({
      inventory: '行囊',
      character: '人物',
      scene: '场景',
    });

    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '少侠',
      seed: 1,
    });
    const engine = new Engine(bundle, state);

    const commands = [
      { type: 'move', playerId: 'p1', dir: '北' },
      { type: 'take', playerId: 'p1', item: 'item.sword' },
      { type: 'take', playerId: 'p1', item: 'item.torch' },
      { type: 'equip', playerId: 'p1', item: 'item.sword' },
      { type: 'move', playerId: 'p1', dir: '南' },
      { type: 'use', playerId: 'p1', item: 'item.torch' },
      { type: 'move', playerId: 'p1', dir: '下' },
      { type: 'take', playerId: 'p1', item: 'item.key' },
      { type: 'move', playerId: 'p1', dir: '上' },
      { type: 'move', playerId: 'p1', dir: '东' },
    ] as const;

    for (const cmd of commands) {
      const res = engine.dispatch(cmd);
      expect(res.ok, `指令失败：${JSON.stringify(cmd)} -> ${res.ok ? '' : res.error}`).toBe(true);
    }

    expect(engine.state.players.p1?.room).toBe('room.gate');

    const roomView = getRoomView({ bundle, state: engine.state }, 'p1');
    expect(roomView.id).toBe('room.gate');
    expect(roomView.items).toContainEqual({
      item: 'item.pill',
      name: '金创药',
      count: 3,
    });
  });
});
