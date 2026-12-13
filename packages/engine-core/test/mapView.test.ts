import {
  Engine,
  createNewGame,
  getAreaMapView,
  computeAreaLayout,
  isCompassDir,
  COMPASS_DIRS,
  DIR_OFFSETS,
} from '../src';
import { miniWorld } from './fixtures/miniWorld';

describe('八方向罗盘与区域缩略地图', () => {
  test('COMPASS_DIRS 与 DIR_OFFSETS 覆盖经典八方向', () => {
    expect(COMPASS_DIRS).toEqual([
      '西北',
      '北',
      '东北',
      '西',
      '东',
      '西南',
      '南',
      '东南',
    ]);
    expect(DIR_OFFSETS['北']).toEqual([0, -1]);
    expect(DIR_OFFSETS['东南']).toEqual([1, 1]);
    expect(isCompassDir('东北')).toBe(true);
    expect(isCompassDir('下')).toBe(false);
  });

  test('computeAreaLayout 支持自动罗盘推导、显式 pos 以及非罗盘出口不重叠回退', () => {
    const bundle = miniWorld();
    // miniWorld 无显式 pos，从起点 room.square 出发：
    // 北 -> room.inn (0, -1)，东 -> room.gate (1, 0)，下 -> room.cellar (非罗盘方向不重叠)
    const layout = computeAreaLayout(bundle, 'town', 'room.square');
    expect(layout['room.square']).toEqual({ x: 0, y: 0 });
    expect(layout['room.inn']).toEqual({ x: 0, y: -1 });
    expect(layout['room.gate']).toEqual({ x: 1, y: 0 });
    expect(layout['room.cellar']).toBeDefined();

    // 任意两个同区域房间坐标都不重合
    const coords = Object.values(layout).map((p) => `${p.x},${p.y}`);
    expect(new Set(coords).size).toBe(coords.length);

    // 显式 pos 优先保留
    bundle.rooms['room.cellar']!.pos = { x: 2, y: 2 };
    const layoutWithPos = computeAreaLayout(bundle, 'town', 'room.square');
    expect(layoutWithPos['room.cellar']).toEqual({ x: 2, y: 2 });
  });

  test('getAreaMapView 遵循迷雾、隐藏出口、未访节点遮罩与探索度统计，且不推进 rng', () => {
    const bundle = miniWorld();
    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '张三',
      seed: 42,
    });
    const engine = new Engine(bundle, state, { debug: true });

    // 给密道加一条 chance visibleIf 以验证不污染 state.rng
    bundle.rooms['room.square']!.exits.push({
      dir: '西北',
      to: 'room.cellar',
      visibleIf: { type: 'all', conds: [{ type: 'flag', flag: 'cellar_found' }, { type: 'chance', p: 0.99 }] },
    });

    const rngBefore = state.rng;
    const m1 = getAreaMapView(engine, 'p1');
    expect(state.rng).toBe(rngBefore);

    expect(m1.areaId).toBe('town');
    expect(m1.areaName).toBe('小镇');
    expect(m1.currentRoomId).toBe('room.square');
    expect(m1.visitedCount).toBe(1);
    expect(m1.totalCount).toBe(4);
    expect(m1.explorationPercent).toBe(25);

    // 仅广场已访问；北(客栈)与东(城门)作为相邻未访节点显示为“未知地点”且无描述；地窖隐藏不可见
    const byId1 = new Map(m1.nodes.map((n) => [n.id, n]));
    expect(byId1.get('room.square')).toMatchObject({
      name: '广场',
      visited: true,
      current: true,
      description: '小镇中央的青石广场。',
    });
    expect(byId1.get('room.inn')).toEqual({
      id: 'room.inn',
      name: '未知地点',
      x: 0,
      y: -1,
      visited: false,
      current: false,
      exits: [],
    });
    expect(byId1.get('room.gate')).toMatchObject({
      id: 'room.gate',
      name: '未知地点',
      visited: false,
      current: false,
    });
    expect(byId1.has('room.cellar')).toBe(false);

    // 去客栈并发现地窖后重新获取地图视图
    engine.dispatch({ type: 'move', playerId: 'p1', dir: '北' });
    engine.dispatch({ type: 'debug.setFlag', playerId: 'p1', flag: 'cellar_found' });
    const m2 = getAreaMapView(engine, 'p1');
    expect(m2.visitedCount).toBe(2);
    expect(m2.explorationPercent).toBe(50);

    const byId2 = new Map(m2.nodes.map((n) => [n.id, n]));
    expect(byId2.get('room.inn')).toMatchObject({
      name: '客栈',
      visited: true,
      current: true,
    });
    expect(byId2.get('room.square')).toMatchObject({
      name: '广场',
      visited: true,
      current: false,
    });
    // 从已访问的广场出现隐藏出口，地窖作为相邻未知节点浮现
    expect(byId2.get('room.cellar')).toMatchObject({
      name: '未知地点',
      visited: false,
    });
    // 广场到城门需要钥匙但尚未持有，出口显示 locked: true
    const squareExits = byId2.get('room.square')!.exits;
    expect(squareExits.find((e) => e.dir === '东')?.locked).toBe(true);
    expect(squareExits.find((e) => e.dir === '北')?.locked).toBeUndefined();
  });

  test('getAreaMapView 在指定未知区域时抛出中文错误', () => {
    const bundle = miniWorld();
    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '张三',
      seed: 1,
    });
    expect(() => getAreaMapView({ bundle, state }, 'p1', 'no-such-area')).toThrow(
      /未知区域/,
    );
  });
});
