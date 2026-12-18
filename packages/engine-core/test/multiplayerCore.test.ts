import {
  Engine,
  type WorldBundle,
  createInitialWorldState,
  createNewGame,
  createPlayerState,
  getRoomView,
  loadPlayerSave,
  loadWorldSave,
  serializePlayerSave,
  serializeWorldSave,
} from '../src';

function createMultiplayerBundle(): WorldBundle {
  return {
    manifest: {
      id: 'mp-test',
      name: '联机测试界',
      version: '1.0.0',
      engineVersion: '1',
      start: {
        room: 'room.square',
        items: [{ item: 'item.blade', count: 1 }],
      },
      stats: [
        { id: 'hp', name: '生命', kind: 'base', default: 100 },
        { id: 'potential', name: '潜能', kind: 'base', default: 10 },
      ],
      equipmentSlots: [{ id: 'weapon', name: '兵器' }],
      progression: {
        realms: [{ id: 'realm.1', name: '初入江湖', title: '新秀', description: '起始' }],
      },
      appearances: [
        {
          id: 'app.male_10',
          name: '十档·玉树临风',
          category: 'default',
          gender: 'male',
          beautyTier: 10,
          preset: 'male_10',
          description: '俊朗非凡',
        },
      ],
      idleActivities: [
        {
          id: 'idle.meditate',
          name: '打坐吐纳',
          category: 'meditate',
          description: '静心修炼',
          cycleTicks: 10,
          rewardSummary: '每 10 秒潜能 +3',
          rewards: { stats: { potential: 3 } },
        },
      ],
      time: {
        ticksPerHour: 6,
        hourNames: ['子', '卯', '午', '酉'],
        startHour: 1,
      },
      idRenames: {},
      globalFlags: [],
      plugins: [],
      terms: {},
      mapReveal: 'all',
    },
    areas: {
      town: { id: 'town', name: '试炼镇', description: '城镇' },
    },
    rooms: {
      'room.square': {
        id: 'room.square',
        name: '广场',
        area: 'town',
        description: '镇心广场。',
        exits: [{ dir: '北', to: 'room.inn' }],
        items: [],
        npcs: [],
      },
      'room.inn': {
        id: 'room.inn',
        name: '客栈',
        area: 'town',
        description: '热闹客栈。',
        exits: [{ dir: '南', to: 'room.square' }],
        items: [],
        npcs: [],
      },
    },
    items: {
      'item.blade': {
        id: 'item.blade',
        name: '木剑',
        description: '练武木剑',
        slot: 'weapon',
        weaponType: 'sword',
        stackable: false,
        maxStack: 1,
        modifiers: [],
        consumable: false,
        value: 10,
        tags: [],
        rarity: 'common',
      },
    },
    npcs: {},
    dialogues: {},
    quests: {},
    clues: {},
    events: {},
    skills: {},
  };
}

describe('M14 多人底层引擎与拆分存档扩展', () => {
  test('支持独立创建/拆解玩家与世界存档并完整往返还原', () => {
    const bundle = createMultiplayerBundle();
    const world = createInitialWorldState(bundle);
    const playerA = createPlayerState(bundle, {
      playerId: 'u_alice',
      playerName: '阿青',
      appearanceId: 'app.male_10',
      tick: world.tick,
    });
    playerA.flags.metMaster = true;
    playerA.visitedRooms['room.inn'] = true;

    const worldJson = serializeWorldSave(world, 42, {
      savedAt: 1700000000000,
      worldId: bundle.manifest.id,
      worldVersion: bundle.manifest.version,
    });
    const playerJson = serializePlayerSave(playerA, {
      savedAt: 1700000000000,
      worldId: bundle.manifest.id,
      worldVersion: bundle.manifest.version,
    });

    const restoredWorld = loadWorldSave(worldJson, bundle);
    const restoredPlayer = loadPlayerSave(
      playerJson,
      bundle,
      restoredWorld.world.tick,
    );

    expect(restoredWorld.rng).toBe(42);
    expect(restoredWorld.world.tick).toBe(world.tick);
    expect(restoredPlayer.player.id).toBe('u_alice');
    expect(restoredPlayer.player.name).toBe('阿青');
    expect(restoredPlayer.player.appearanceId).toBe('app.male_10');
    expect(restoredPlayer.player.flags.metMaster).toBe(true);
    expect(restoredPlayer.player.visitedRooms['room.inn']).toBe(true);
  });

  test('动态挂载/卸载玩家、同房在线侠客视图、移动进出广播与社交指令全闭环', () => {
    const bundle = createMultiplayerBundle();
    const initial = createNewGame(bundle, {
      playerId: 'u_alice',
      playerName: '阿青',
      appearanceId: 'app.male_10',
      seed: 1,
    });
    const engine = new Engine(bundle, initial);

    const bob = createPlayerState(bundle, {
      playerId: 'u_bob',
      playerName: '独孤客',
      tick: engine.state.world.tick,
    });
    engine.attachPlayer(bob);

    // A 能听到 B 踏入提示并在 roomView.players 中看到 B
    expect(
      engine.state.players.u_alice!.log.some((e) =>
        e.text.includes('「独孤客」踏入了此地'),
      ),
    ).toBe(true);

    // B 开启挂机，A 查看同房在线侠客可看到「挂机中」状态与境界容貌
    expect(
      engine.dispatch({
        type: 'startIdle',
        playerId: 'u_bob',
        activityId: 'idle.meditate',
      }).ok,
    ).toBe(true);

    const roomForA = getRoomView(engine, 'u_alice');
    expect(roomForA.players).toHaveLength(1);
    expect(roomForA.players[0]!.name).toBe('独孤客');
    expect(roomForA.players[0]!.realmName).toBe('初入江湖');
    expect(roomForA.players[0]!.activityLabel).toBe('挂机中');

    // A 端详 B
    expect(
      engine.dispatch({
        type: 'inspectPlayer',
        playerId: 'u_alice',
        targetPlayerId: 'u_bob',
      }).ok,
    ).toBe(true);
    expect(
      engine.state.players.u_alice!.log.some((e) =>
        e.text.includes('仔细端详了「独孤客」'),
      ),
    ).toBe(true);

    // 同房发言、密语、全服传音
    expect(
      engine.dispatch({ type: 'say', playerId: 'u_alice', text: '少侠早安！' })
        .ok,
    ).toBe(true);
    expect(
      engine.state.players.u_bob!.log.some((e) =>
        e.text.includes('阿青说道：「少侠早安！」'),
      ),
    ).toBe(true);

    expect(
      engine.dispatch({
        type: 'whisper',
        playerId: 'u_bob',
        targetPlayerId: 'u_alice',
        text: '城门有秘宝',
      }).ok,
    ).toBe(true);
    expect(
      engine.state.players.u_alice!.log.some((e) =>
        e.text.includes('【密语 ← 独孤客】「城门有秘宝」'),
      ),
    ).toBe(true);

    // A 向北移动到客栈：B 收到离去提示，双方同房列表均不再互相包含
    expect(
      engine.dispatch({ type: 'move', playerId: 'u_alice', dir: '北' }).ok,
    ).toBe(true);
    expect(
      engine.state.players.u_bob!.log.some((e) =>
        e.text.includes('「阿青」向北离去'),
      ),
    ).toBe(true);
    expect(getRoomView(engine, 'u_bob').players).toHaveLength(0);

    // 全服传音即便不同房也能收到
    expect(
      engine.dispatch({
        type: 'worldChat',
        playerId: 'u_alice',
        text: '客栈有茶！',
      }).ok,
    ).toBe(true);
    expect(
      engine.state.players.u_bob!.log.some((e) =>
        e.text.includes('【江湖传音】阿青：「客栈有茶！」'),
      ),
    ).toBe(true);

    // B 下线卸载，A 未在同房则不影响，若同房会收到暂别提示
    const detachedBob = engine.detachPlayer('u_bob');
    expect(detachedBob?.activeIdle?.activityId).toBe('idle.meditate');
    expect(engine.state.players.u_bob).toBeUndefined();
  });
});
