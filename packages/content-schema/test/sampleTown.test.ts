import * as path from 'node:path';
import {
  Engine,
  createNewGame,
  getAreaMapView,
  getRoomView,
} from '@mud/engine-core';
import { compileWorld } from '../src/index';
import { readWorldDir } from '../src/node/index';

describe('试炼小镇世界包端到端测试', () => {
  test('编译无误、支持八方向探索迷雾并能走通主流程', async () => {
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
      map: '地图',
      system: '系统',
    });

    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '少侠',
      seed: 1,
    });
    const engine = new Engine(bundle, state);

    // 初始迷雾：地窖不可见
    const initialMap = getAreaMapView(engine, 'p1');
    expect(initialMap.areaDescription).toBeTruthy();
    expect(initialMap.nodes.some((n) => n.id === 'room.cellar')).toBe(false);
    expect(initialMap.visitedCount).toBe(1);
    expect(initialMap.totalCount).toBe(9);

    // 测试斜向八方向移动：东北铁匠铺 → 西南广场 → 西北古井院落 → 东南广场 → 东南茶寮 → 西北广场
    const compassMoves = ['东北', '西南', '西北', '东南', '东南', '西北'];
    for (const dir of compassMoves) {
      const res = engine.dispatch({ type: 'move', playerId: 'p1', dir });
      expect(res.ok, `方向 ${dir} 移动失败`).toBe(true);
    }
    expect(engine.state.players.p1?.room).toBe('room.square');

    // 继续主线：拿剑、拿火折子、点折子、探地窖、取钥匙、开城门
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

    const mapAfter = getAreaMapView(engine, 'p1');
    expect(mapAfter.nodes.some((n) => n.id === 'room.cellar' && n.visited)).toBe(true);

    const roomView = getRoomView({ bundle, state: engine.state }, 'p1');
    expect(roomView.id).toBe('room.gate');
    expect(roomView.items).toContainEqual(
      expect.objectContaining({
        item: 'item.pill',
        name: '金创药',
        count: 3,
      }),
    );
  });
});
