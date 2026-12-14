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

    // 默认 mapReveal: 'all' 下，未踏足的客栈/城门已解锁真实地名与 exits（但 visited: false）；地窖隐藏不可见
    const byId1 = new Map(m1.nodes.map((n) => [n.id, n]));
    expect(byId1.get('room.square')).toMatchObject({
      name: '广场',
      visited: true,
      current: true,
      description: '小镇中央的青石广场。',
    });
    expect(byId1.get('room.inn')).toMatchObject({
      id: 'room.inn',
      name: '客栈',
      x: 0,
      y: -1,
      visited: false,
      current: false,
    });
    expect(byId1.get('room.gate')).toMatchObject({
      id: 'room.gate',
      name: '城门',
      visited: false,
      current: false,
    });
    expect(byId1.has('room.cellar')).toBe(false);

    // 显式开启 mapReveal: 'fog' 时恢复未访节点遮罩为“未知地点”
    bundle.manifest.mapReveal = 'fog';
    const mFog = getAreaMapView(engine, 'p1');
    expect(mFog.nodes.find((n) => n.id === 'room.inn')?.name).toBe('未知地点');
    delete bundle.manifest.mapReveal;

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
    // 从已访问的广场出现隐藏出口，地窖作为未踏足但已解锁真实名节点浮现
    expect(byId2.get('room.cellar')).toMatchObject({
      name: '地窖',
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

  test('getAreaMapView 展示全图所有非隐藏房间（含跨步未访节点）并隐藏未解锁的隐藏房间', () => {
    const bundle = miniWorld();
    // 在客栈北面再接一个两步之外的房间 room.garden，以及地窖深处再接 room.vault
    bundle.rooms['room.inn']!.exits.push({ dir: '北', to: 'room.garden' });
    bundle.rooms['room.garden'] = {
      id: 'room.garden',
      area: 'town',
      name: '后院',
      description: '客栈后院。',
      exits: [{ dir: '南', to: 'room.inn' }],
      items: [],
      npcs: [],
    };
    bundle.rooms['room.cellar']!.exits.push({ dir: '深处', to: 'room.vault' });
    bundle.rooms['room.vault'] = {
      id: 'room.vault',
      area: 'town',
      name: '密室',
      description: '地窖深处密室。',
      exits: [{ dir: '出', to: 'room.cellar' }],
      items: [],
      npcs: [],
    };

    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '张三',
      seed: 1,
    });
    const m = getAreaMapView({ bundle, state }, 'p1');
    const byId = new Map(m.nodes.map((n) => [n.id, n]));

    // 从广场出发，两步外的后院也直接显示真实名称（visited: false）
    expect(byId.get('room.garden')).toMatchObject({
      name: '后院',
      visited: false,
    });
    // 隐藏地窖及其深处密室在未解锁前绝不出现在全图
    expect(byId.has('room.cellar')).toBe(false);
    expect(byId.has('room.vault')).toBe(false);
    // 客栈到后院的边在全图上可见（默认全部解锁）
    expect(
      m.edges.some((e) => e.from === 'room.inn' && e.to === 'room.garden' && e.discovered),
    ).toBe(true);
  });
});
