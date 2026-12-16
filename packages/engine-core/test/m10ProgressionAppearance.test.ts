import {
  Engine,
  createNewGame,
  getPlayerView,
  getRoomView,
  getStatBreakdown,
  loadSave,
  serializeSave,
  type WorldBundle,
} from '../src';

function createM10TestBundle(): WorldBundle {
  return {
    manifest: {
      id: 'm10-test-world',
      name: 'M10 演武示范界',
      version: '1.0.0',
      engineVersion: '1',
      start: {
        room: 'room.hub',
        stats: { 气血: 80, 经验: 0, 精力池: 50 },
      },
      stats: [
        { id: '根骨', name: '根骨', kind: 'base', default: 5, group: 'primary' },
        { id: '经验', name: '经验', kind: 'base', default: 0, group: 'progression' },
        { id: '精力池', name: '精力池', kind: 'base', default: 50, group: 'progression' },
        { id: '气血', name: '体魄', kind: 'resource', max: '根骨 * 10 + 30', group: 'vital' },
        { id: '攻势', name: '攻势', kind: 'derived', formula: '根骨 * 2', group: 'combat' },
      ],
      equipmentSlots: [{ id: 'weapon', name: '兵刃' }],
      combat: {
        hpStat: '气血',
        attackStat: '攻势',
      },
      time: { ticksPerHour: 10, hourNames: ['晨', '暮'], startHour: 0 },
      globalFlags: [],
      idRenames: {},
      plugins: [],
      lifecycle: {
        afterlife: {
          realmName: '往生境',
          realmIntro: '重返起点。',
          reviveOptions: [
            {
              id: 'revive_hub',
              label: '借魂还阳',
              description: '回到中心点',
              mode: 'revive',
              room: 'room.hub',
            },
          ],
        },
      },
      progression: {
        label: '境界修为',
        actionLabel: '闭关突破',
        realms: [
          {
            id: 'realm.t1',
            name: '初阶',
            title: '新秀',
            description: '起步阶段。',
          },
          {
            id: 'realm.t2',
            name: '二阶',
            title: '好手',
            description: '第二重境。',
            requirements: [
              { type: 'stat', stat: '经验', gte: 20 },
            ],
            requirementHints: ['经验达到 20'],
            costStats: { 精力池: 15 },
            modifiers: [
              { stat: '攻势', add: 6 },
              { stat: '根骨', add: 2 },
            ],
            onBreakthrough: [
              { type: 'unlockAppearance', appearance: 'app.realm_master' },
            ],
          },
          {
            id: 'realm.t3',
            name: '三阶',
            title: '宗匠',
            description: '登峰阶段。',
            requirements: [{ type: 'realmAtLeast', realm: 'realm.t2' }],
          },
        ],
      },
      appearances: [
        {
          id: 'app.def_1',
          name: '青衫客',
          preset: 'wanderer_m',
          category: 'default',
          description: '基础形象一',
        },
        {
          id: 'app.def_2',
          name: '素衣行',
          preset: 'wanderer_f',
          category: 'default',
          description: '基础形象二',
        },
        {
          id: 'app.realm_master',
          name: '宗匠风姿',
          preset: 'grandmaster',
          category: 'special',
          description: '突破二阶解锁',
          unlockHint: '突破至二阶',
          unlockIf: { type: 'realmAtLeast', realm: 'realm.t2' },
        },
        {
          id: 'app.afterlife_walker',
          name: '归魂者',
          preset: 'underworld_walker',
          category: 'special',
          description: '往生归来解锁',
          unlockHint: '经历往生归来',
          unlockIf: { type: 'afterlife', minDeaths: 1 },
        },
      ],
    },
    areas: {
      core: {
        id: 'core',
        name: '核心区',
        backdrop: { kind: 'town_square', intensity: 0.5 },
      },
    },
    rooms: {
      'room.hub': {
        id: 'room.hub',
        area: 'core',
        name: '广场',
        description: '中央广场。',
        exits: [{ dir: '北', to: 'room.arena' }],
        items: [],
        npcs: [],
      },
      'room.arena': {
        id: 'room.arena',
        area: 'core',
        name: '演武坪',
        description: '山巅试剑坪。',
        backdrop: { kind: 'mountain_arena', intensity: 0.65 },
        exits: [{ dir: '南', to: 'room.hub' }],
        items: [],
        npcs: [],
      },
    },
    items: {},
    npcs: {},
  };
}

describe('M10 境界晋升、容貌图鉴与氛围背景纯引擎系统', () => {
  test('境界门槛校验、消耗扣减、属性加成来源拆解与随阶解锁特殊容貌', () => {
    const bundle = createM10TestBundle();
    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '林风',
      seed: 101,
      appearanceId: 'app.def_2',
    });
    const engine = new Engine(bundle, state);

    // 初始视图：初阶境界 + 已选 app.def_2 + 区域继承氛围背景
    const initView = getPlayerView(engine, 'p1');
    expect(initView.realm?.current.id).toBe('realm.t1');
    expect(initView.realm?.canBreakthrough).toBe(false);
    expect(initView.appearance?.current?.id).toBe('app.def_2');
    expect(initView.appearance?.unlockedCount).toBe(2);
    expect(getRoomView(engine, 'p1').backdrop?.kind).toBe('town_square');

    // 移动到演武坪优先读取房间专属氛围背景
    engine.dispatch({ type: 'move', playerId: 'p1', dir: '北' });
    expect(getRoomView(engine, 'p1').backdrop?.kind).toBe('mountain_arena');

    // 条件不足时禁止突破，未解锁特殊容貌禁止切换
    const failBt = engine.dispatch({ type: 'breakthrough', playerId: 'p1' });
    expect(failBt.ok).toBe(false);
    if (!failBt.ok) {
      expect(failBt.error).toContain('经验达到 20');
    }

    const failApp = engine.dispatch({
      type: 'selectAppearance',
      playerId: 'p1',
      appearanceId: 'app.realm_master',
    });
    expect(failApp.ok).toBe(false);
    if (!failApp.ok) {
      expect(failApp.error).toContain('尚未解锁');
    }

    // 补足经验后成功突破至二阶，扣除精力池 15，攻势注入「境界」加成，解锁 app.realm_master
    engine.state.players.p1!.stats['经验'] = 25;
    const okBt = engine.dispatch({ type: 'breakthrough', playerId: 'p1' });
    expect(okBt.ok).toBe(true);

    const afterView = getPlayerView(engine, 'p1');
    expect(afterView.realm?.current.id).toBe('realm.t2');
    expect(engine.state.players.p1!.stats['精力池']).toBe(35);

    const atkBreakdown = getStatBreakdown(bundle, engine.state.players.p1!, '攻势');
    expect(atkBreakdown.sources.some((s) => s.sourceKind === 'realm')).toBe(true);
    // 根骨 5+2=7 -> 公式 7*2=14, 加上境界直接 +6 = 20
    expect(atkBreakdown.finalValue).toBe(20);

    // 切换已解锁特殊容貌
    const okApp = engine.dispatch({
      type: 'selectAppearance',
      playerId: 'p1',
      appearanceId: 'app.realm_master',
    });
    expect(okApp.ok).toBe(true);
    expect(getPlayerView(engine, 'p1').appearance?.current?.id).toBe(
      'app.realm_master',
    );
  });

  test('往生复活自动解锁归魂特殊容貌，且兼容无境界/容貌字段的旧版本存档迁移', () => {
    const bundle = createM10TestBundle();
    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '宿行者',
      seed: 202,
    });
    const engine = new Engine(bundle, state, { debug: true });

    // 调试进入往生境并借魂还阳 -> 自动触发 afterlife: { minDeaths: 1 } 解锁 app.afterlife_walker
    engine.dispatch({
      type: 'debug.enterAfterlife',
      playerId: 'p1',
      cause: '试炼陨落',
    });
    const res = engine.dispatch({
      type: 'resolveAfterlife',
      playerId: 'p1',
      optionId: 'revive_hub',
    });
    expect(res.ok).toBe(true);
    expect(
      getPlayerView(engine, 'p1').appearance?.items.find(
        (a) => a.id === 'app.afterlife_walker',
      )?.unlocked,
    ).toBe(true);

    // 模拟加载去除 realmId/appearanceId/unlockedAppearances 的旧存档，应无告警平滑补齐默认值
    const rawSave = JSON.parse(serializeSave(engine.state, { savedAt: 1000 })) as {
      state: { players: Record<string, Record<string, unknown>> };
    };
    delete rawSave.state.players.p1!.realmId;
    delete rawSave.state.players.p1!.appearanceId;
    delete rawSave.state.players.p1!.unlockedAppearances;

    const loaded = loadSave(JSON.stringify(rawSave), bundle);
    expect(loaded.warnings).toEqual([]);
    expect(loaded.state.players.p1!.realmId).toBe('realm.t1');
    expect(loaded.state.players.p1!.appearanceId).toBe('app.def_1');
    expect(loaded.state.players.p1!.unlockedAppearances).toContain('app.def_1');
  });
});
