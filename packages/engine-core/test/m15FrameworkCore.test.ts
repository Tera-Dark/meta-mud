import {
  DEFAULT_PUBLIC_RESPAWN_TICKS,
  Engine,
  type EnginePlugin,
  type WorldBundle,
  applyPlayerStatus,
  createNewGame,
  createPlayerState,
  getRoomStacks,
  getRoomView,
  loadPlayerSave,
  serializePlayerSave,
} from '../src';

function createM15Bundle(): WorldBundle {
  return {
    manifest: {
      id: 'm15-framework',
      name: 'M15 底层扩展界',
      version: '1.0.0',
      engineVersion: '1',
      start: {
        room: 'room.square',
        items: [{ item: 'item.sword', count: 1 }],
        skills: [{ skill: 'skill.sword', level: 1, equip: true }],
      },
      stats: [
        { id: 'hp', name: '生命', kind: 'resource', max: '100', default: 100, min: 0 },
        { id: 'energy', name: '精力', kind: 'resource', max: '80', default: 80, min: 0 },
        { id: 'atk', name: '攻强', kind: 'base', default: 20 },
        { id: 'def', name: '护甲', kind: 'base', default: 2 },
        { id: 'dodge', name: '身法', kind: 'base', default: 5 },
      ],
      equipmentSlots: [{ id: 'weapon', name: '兵器' }],
      combat: {
        hpStat: 'hp',
        energyStat: 'energy',
        attackStat: 'atk',
        defenseStat: 'def',
        dodgeStat: 'dodge',
        weaponSlot: 'weapon',
        defaultWeaponType: 'sword',
      },
      skillSlots: [{ id: 'weapon', name: '兵器技艺', kind: 'weapon' }],
      statusEffects: [
        {
          id: 'status.poison',
          name: '寒毒侵脉',
          description: '每 5 秒持续损耗生命',
          severity: 'debuff',
          durationTicks: 16,
          tickInterval: 5,
          tickStats: { hp: -6 },
          tickMessage: '寒毒发作，生命 -6！',
        },
        {
          id: 'status.iron_shield',
          name: '金钟护体',
          description: '受击减半并反震三成',
          severity: 'buff',
          durationTicks: 30,
          damageInMul: 0.5,
          reflectRatio: 0.3,
        },
      ],
      dungeons: [
        {
          id: 'dungeon.vault',
          name: '试炼秘窟',
          description: '多人独立副本测试区',
          areaId: 'area.vault',
          entryRoom: 'room.vault_hall',
          difficulty: 'normal',
        },
      ],
      time: { ticksPerHour: 60, hourNames: ['子', '卯', '午', '酉'], startHour: 0 },
      globalFlags: [],
      idRenames: {},
      plugins: [],
      terms: {},
      mapReveal: 'all',
    },
    areas: {
      'area.town': { id: 'area.town', name: '主城' },
      'area.vault': { id: 'area.vault', name: '试炼秘窟', isDungeon: true },
    },
    rooms: {
      'room.square': {
        id: 'room.square',
        area: 'area.town',
        name: '青石广场',
        description: '安全休养广场',
        behaviors: ['safe_zone', 'rest_regen'],
        exits: [{ dir: '东', to: 'room.wild' }],
        items: [{ item: 'item.herb', count: 2 }],
        npcs: ['npc.dummy'],
      },
      'room.wild': {
        id: 'room.wild',
        area: 'area.town',
        name: '荒野',
        description: '可切磋亦可实战之处',
        exits: [{ dir: '西', to: 'room.square' }],
        items: [],
        npcs: ['npc.dummy'],
      },
      'room.vault_hall': {
        id: 'room.vault_hall',
        area: 'area.vault',
        name: '秘窟前厅',
        description: '秘境前厅',
        exits: [],
        items: [{ item: 'item.relic', count: 1 }],
        npcs: [],
        props: [
          {
            id: 'prop.chest',
            name: '古铜箱',
            description: '密封的铜箱',
            initialState: { opened: false },
            actions: [
              {
                id: 'open',
                label: '开启铜箱',
                effects: [{ type: 'setPropState', prop: 'prop.chest', key: 'opened', value: true }],
              },
            ],
          },
        ],
      },
    },
    items: {
      'item.sword': {
        id: 'item.sword',
        name: '铁剑',
        description: '制式长剑',
        slot: 'weapon',
        weaponType: 'sword',
        stackable: false,
        maxStack: 1,
        modifiers: [],
        consumable: false,
        value: 10,
        tags: [],
      },
      'item.herb': {
        id: 'item.herb',
        name: '止血草',
        description: '公共主城草药',
        stackable: true,
        maxStack: 99,
        modifiers: [],
        consumable: true,
        value: 5,
        tags: [],
      },
      'item.relic': {
        id: 'item.relic',
        name: '秘窟玉简',
        description: '秘境独享宝物',
        stackable: true,
        maxStack: 10,
        modifiers: [],
        consumable: false,
        value: 50,
        tags: [],
      },
    },
    npcs: {
      'npc.dummy': {
        id: 'npc.dummy',
        name: '守关木偶',
        description: '战斗训练木偶',
        combat: {
          hp: 150,
          attack: 30,
          defense: 2,
          dodge: 0,
          sparAllowed: true,
          moves: [
            {
              id: 'm_hit',
              name: '沉重一击',
              minLevel: 1,
              type: 'attack',
              power: 1,
              anim: 'palm',
              text: '{attacker}挥臂击向{defender}！',
            },
          ],
        },
      },
    },
    skills: {
      'skill.sword': {
        id: 'skill.sword',
        name: '基础剑式',
        slot: 'weapon',
        weaponTypes: ['sword'],
        description: '基础剑技',
        maxLevel: 10,
        moves: [
          {
            id: 'slash',
            name: '平沙落雁',
            minLevel: 1,
            type: 'attack',
            power: 1,
            anim: 'slash',
            text: '{attacker}一剑挥出！',
          },
        ],
      },
    },
    dialogues: {},
    quests: {},
    clues: {},
    events: {},
  };
}

describe('M15-A 底层框架升级：副本隔离、公共重生、Hook 管道与状态/房间行为', () => {
  test('多人并发进入同一秘境彼此完全隔离，重置互不干扰且可拆分存档往返', () => {
    const bundle = createM15Bundle();
    const state = createNewGame(bundle, {
      playerId: 'u_a',
      playerName: '侠客A',
      seed: 1,
    });
    const engine = new Engine(bundle, state);
    const playerB = createPlayerState(bundle, {
      playerId: 'u_b',
      playerName: '侠客B',
    });
    engine.attachPlayer(playerB);

    expect(
      engine.dispatch({ type: 'enterDungeon', playerId: 'u_a', dungeonId: 'dungeon.vault' }).ok,
    ).toBe(true);
    engine.dispatch({ type: 'tick', ticks: 1 });
    expect(
      engine.dispatch({ type: 'enterDungeon', playerId: 'u_b', dungeonId: 'dungeon.vault' }).ok,
    ).toBe(true);

    // 不同实例互不可见
    expect(getRoomView(engine, 'u_a').players).toHaveLength(0);
    expect(getRoomView(engine, 'u_b').players).toHaveLength(0);

    // A 拿走自己副本的秘窟玉简并开启铜箱
    expect(
      engine.dispatch({ type: 'take', playerId: 'u_a', item: 'item.relic', count: 1 }).ok,
    ).toBe(true);
    expect(
      engine.dispatch({ type: 'interact', playerId: 'u_a', prop: 'prop.chest', action: 'open' }).ok,
    ).toBe(true);

    expect(getRoomView(engine, 'u_a').items).toHaveLength(0);
    // B 的独立实例仍然保有秘窟玉简，且公共 world 未被污染
    expect(getRoomView(engine, 'u_b').items).toHaveLength(1);
    expect(getRoomView(engine, 'u_b').items[0]!.item).toBe('item.relic');

    // A 重置自己的副本恢复宝物，B 正在进行的进度仍保留
    expect(
      engine.dispatch({ type: 'interact', playerId: 'u_b', prop: 'prop.chest', action: 'open' }).ok,
    ).toBe(true);
    expect(
      engine.dispatch({ type: 'resetDungeon', playerId: 'u_a' }).ok,
    ).toBe(true);
    expect(getRoomView(engine, 'u_a').items).toHaveLength(1);
    expect(engine.state.players.u_b!.activeDungeon?.propStates?.['prop.chest']?.opened).toBe(true);

    // 独立拆分存档保留副本实例上下文
    const savedA = serializePlayerSave(engine.state.players.u_a!, {
      savedAt: 1700000000000,
      worldId: bundle.manifest.id,
      worldVersion: bundle.manifest.version,
    });
    const loadedA = loadPlayerSave(savedA, bundle, engine.state.world.tick);
    expect(loadedA.player.activeDungeon?.instanceId).toBe(
      engine.state.players.u_a!.activeDungeon?.instanceId,
    );
    expect(loadedA.player.activeDungeon?.roomItems?.['room.vault_hall']?.[0]?.item).toBe(
      'item.relic',
    );
  });

  test('公共主世界房间物品拾取后随 tick 周期重生', () => {
    const bundle = createM15Bundle();
    const state = createNewGame(bundle, {
      playerId: 'u_a',
      playerName: '采集者',
      seed: 2,
    });
    const engine = new Engine(bundle, state);

    expect(
      engine.dispatch({ type: 'take', playerId: 'u_a', item: 'item.herb', count: 2 }).ok,
    ).toBe(true);
    expect(getRoomStacks(engine.state, 'room.square')).toHaveLength(0);

    // 推进至默认 120 tick 重生周期（单步 1 tick 触发）
    for (let i = 0; i < DEFAULT_PUBLIC_RESPAWN_TICKS; i += 1) {
      engine.dispatch({ type: 'tick', ticks: 1 });
    }
    const afterStacks = getRoomStacks(engine.state, 'room.square') ?? [];
    expect(
      afterStacks.find((s: { item: string; count: number }) => s.item === 'item.herb')?.count,
    ).toBe(2);
  });

  test('EnginePlugin.hooks、状态周期扣血/护盾反伤与安全区/休养区房间行为生效', () => {
    const bundle = createM15Bundle();
    let tickHookCount = 0;
    let afterEventsSeen = 0;

    const hookPlugin: EnginePlugin = {
      name: 'm15-hook-test',
      hooks: {
        beforeCommand(cmd) {
          if (cmd.type === 'drop') {
            return '插件钩子拦截：当前测试禁止丢弃物品。';
          }
        },
        modifyDamage(info) {
          return info.attackerSide === 'player' ? info.damage + 10 : info.damage;
        },
        onTick(ticks) {
          tickHookCount += ticks;
        },
        afterEvents(events) {
          afterEventsSeen += events.length;
        },
      },
    };

    const state = createNewGame(bundle, {
      playerId: 'u_a',
      playerName: '剑修',
      seed: 9,
    });
    const engine = new Engine(bundle, state, { plugins: [hookPlugin], debug: true });

    // beforeCommand 拦截 drop
    const blockedDrop = engine.dispatch({
      type: 'drop',
      playerId: 'u_a',
      item: 'item.sword',
      count: 1,
    });
    expect(blockedDrop.ok).toBe(false);
    if (!blockedDrop.ok) {
      expect(blockedDrop.error).toContain('插件钩子拦截');
    }

    // safe_zone 房间禁止 real 生死实战，允许 spar 切磋
    const blockedReal = engine.dispatch({
      type: 'startCombat',
      playerId: 'u_a',
      npc: 'npc.dummy',
      mode: 'real',
    });
    expect(blockedReal.ok).toBe(false);
    if (!blockedReal.ok) {
      expect(blockedReal.error).toContain('安全清修之地');
    }

    // 施加中毒状态，连续 tick 触发周期扣血（tickInterval=5, hp=-6）
    engine.dispatch({
      type: 'move',
      playerId: 'u_a',
      dir: '东',
    });
    applyPlayerStatus(
      {
        bundle,
        state: engine.state,
        playerId: 'u_a',
        rng: engine.state,
        emit: (ev) => {
          if (ev.type === 'statusApplied') {
            engine.state.players.u_a!.statuses![ev.statusId] = {
              statusId: ev.statusId,
              appliedAtTick: ev.appliedAtTick,
              expiresAtTick: ev.expiresAtTick,
            };
          }
        },
        check: () => true,
        run: () => {},
      },
      'status.poison',
    );
    for (let i = 0; i < 6; i += 1) {
      engine.dispatch({ type: 'tick', ticks: 1 });
    }
    expect(engine.state.players.u_a!.stats.hp).toBe(94);
    expect(tickHookCount).toBe(6);
    expect(afterEventsSeen).toBeGreaterThan(0);

    // 回到安全休养广场：tick 走到 10 时先触发第 2 次毒伤(-6 -> 88)，再触发休养区自动回血(+2 -> 90)
    engine.dispatch({ type: 'move', playerId: 'u_a', dir: '西' });
    for (let i = 0; i < 4; i += 1) {
      engine.dispatch({ type: 'tick', ticks: 1 });
    }
    expect(engine.state.players.u_a!.stats.hp).toBe(90);

    // 去荒野开护盾（减伤50%+反伤30%）进入实战，校验反伤与 modifyDamage(+10)
    engine.dispatch({ type: 'move', playerId: 'u_a', dir: '东' });
    engine.state.players.u_a!.statuses!['status.iron_shield'] = {
      statusId: 'status.iron_shield',
      appliedAtTick: engine.state.world.tick,
      expiresAtTick: engine.state.world.tick + 30,
    };
    expect(
      engine.dispatch({
        type: 'startCombat',
        playerId: 'u_a',
        npc: 'npc.dummy',
        mode: 'real',
      }).ok,
    ).toBe(true);
    expect(
      engine.dispatch({ type: 'combatTurn', playerId: 'u_a', action: 'attack' }).ok,
    ).toBe(true);
    const combat = engine.state.players.u_a!.combat!;
    expect(combat.log.some((entry) => entry.text.includes('护体反震生效'))).toBe(true);
  });
});
