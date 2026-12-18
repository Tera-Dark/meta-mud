import {
  Engine,
  type WorldBundle,
  checkCommandStateGuard,
  createNewGame,
  createPlayerState,
  evaluateAccessLock,
  getPvpView,
} from '../src';

function createPvpTestBundle(): WorldBundle {
  return {
    manifest: {
      id: 'm15-pvp-test',
      name: 'M15 比武测试界',
      version: '1.0.0',
      engineVersion: '1',
      start: {
        room: 'room.safe',
        items: [
          { item: 'item.token', count: 1 },
          { item: 'item.sword', count: 1 },
        ],
        skills: [{ skill: 'skill.sword', level: 2, equip: true }],
      },
      stats: [
        { id: 'hp', name: '生命', kind: 'resource', max: '100', default: 100, min: 0 },
        { id: 'energy', name: '精力', kind: 'resource', max: '60', default: 60, min: 0 },
        { id: 'atk', name: '攻强', kind: 'base', default: 25 },
        { id: 'def', name: '护甲', kind: 'base', default: 4 },
        { id: 'dodge', name: '身法', kind: 'base', default: 5 },
      ],
      progression: {
        realms: [
          { id: 'realm.1', name: '初境', description: '入门境界' },
          { id: 'realm.2', name: '二境', description: '登堂入室' },
        ],
      },
      equipmentSlots: [{ id: 'weapon', name: '兵器' }],
      combat: {
        hpStat: 'hp',
        energyStat: 'energy',
        attackStat: 'atk',
        defenseStat: 'def',
        dodgeStat: 'dodge',
        weaponSlot: 'weapon',
        defaultWeaponType: 'unarmed',
      },
      skillSlots: [{ id: 'weapon', name: '兵器技艺', kind: 'weapon' }],
      statusEffects: [
        {
          id: 'status.focus',
          name: '凝神',
          description: '心神专注',
          severity: 'buff',
          durationTicks: 20,
        },
      ],
      lifecycle: {
        afterlife: {
          realmName: '往生殿',
          realmIntro: '阳寿暂尽',
          reviveOptions: [
            {
              id: 'revive',
              label: '借体还魂',
              mode: 'revive',
              description: '重塑肉身返回尘世',
            },
          ],
        },
      },
      time: { ticksPerHour: 60, hourNames: ['子', '卯', '午', '酉'], startHour: 0 },
      globalFlags: [],
      idRenames: {},
      plugins: [],
      terms: {},
      mapReveal: 'all',
    },
    areas: {
      'area.main': { id: 'area.main', name: '主域' },
    },
    rooms: {
      'room.safe': {
        id: 'room.safe',
        area: 'area.main',
        name: '清修坛',
        description: '安全区',
        behaviors: ['safe_zone'],
        exits: [{ dir: '东', to: 'room.arena' }],
        items: [],
        npcs: [],
      },
      'room.arena': {
        id: 'room.arena',
        area: 'area.main',
        name: '演武坪',
        description: '可生死较量的空地',
        exits: [{ dir: '西', to: 'room.safe' }],
        items: [],
        npcs: [],
      },
    },
    items: {
      'item.token': {
        id: 'item.token',
        name: '门牌',
        description: '信物',
        stackable: false,
        maxStack: 1,
        modifiers: [],
        consumable: false,
        value: 1,
        tags: [],
      },
      'item.sword': {
        id: 'item.sword',
        name: '长剑',
        description: '制式三尺青锋',
        slot: 'weapon',
        weaponType: 'sword',
        stackable: false,
        maxStack: 1,
        modifiers: [],
        consumable: false,
        value: 10,
        tags: [],
      },
    },
    npcs: {},
    skills: {
      'skill.sword': {
        id: 'skill.sword',
        name: '青云剑诀',
        description: '剑法',
        slot: 'weapon',
        weaponTypes: ['sword'],
        maxLevel: 10,
        moves: [
          {
            id: 'move.slash',
            name: '平沙落雁',
            type: 'attack',
            minLevel: 1,
            power: 1.0,
            anim: 'slash',
            text: '{attacker}一招平沙落雁攻向{defender}！',
          },
          {
            id: 'move.burst',
            name: '孤星贯月',
            type: 'active',
            minLevel: 1,
            power: 1.6,
            cost: 10,
            cooldown: 1,
            anim: 'thrust',
            text: '{attacker}催动孤星贯月直刺{defender}！',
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

describe('M15-B CmdSet 状态守卫、声明式权限锁与多人 PVP 系统', () => {
  test('evaluateAccessLock 支持 flag/hasItem/hasStatus/realm>=/stat 与 and/or 组合求值', () => {
    const bundle = createPvpTestBundle();
    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '甲',
      seed: 11,
    });
    state.players.p1!.realmId = 'realm.2';
    state.players.p1!.flags['passed_trial'] = true;
    state.players.p1!.statuses = {
      'status.focus': {
        statusId: 'status.focus',
        appliedAtTick: 0,
        expiresAtTick: 20,
      },
    };

    const ctx = { bundle, state, playerId: 'p1', rng: state };
    expect(evaluateAccessLock('hasItem:item.token and realm>=1', ctx)).toBe(true);
    expect(evaluateAccessLock('flag:passed_trial and hasStatus:status.focus', ctx)).toBe(true);
    expect(evaluateAccessLock('!flag:passed_trial or stat:atk>=25', ctx)).toBe(true);
    expect(evaluateAccessLock('!hasStatus:status.focus and stat:atk>=99', ctx)).toBe(false);
    expect(evaluateAccessLock('stat:atk>=30 or realm>=1', ctx)).toBe(true);
  });

  test('checkCommandStateGuard 拦截往生境与活跃 PVP 中的互斥指令并放行白名单与 debug 指令', () => {
    const bundle = createPvpTestBundle();
    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '甲',
      seed: 1,
    });
    const engine = new Engine(bundle, state, { debug: true });
    engine.attachPlayer(createPlayerState(bundle, { playerId: 'p2', playerName: '乙' }));

    // 1. 往生境拦截 PVP 邀战
    engine.state.players.p1!.afterlife = {
      active: true,
      cause: 'test',
      killerName: '试炼',
      diedAtRoomId: 'room.arena',
      diedAtRoomName: '演武坪',
      diedAtTick: 1,
    };
    expect(
      checkCommandStateGuard(
        { type: 'challengePlayer', playerId: 'p1', targetPlayerId: 'p2', mode: 'spar' },
        engine.state,
        'p1',
      ),
    ).toContain('往生境');
    expect(
      checkCommandStateGuard(
        { type: 'debug.goto', playerId: 'p1', room: 'room.arena' },
        engine.state,
        'p1',
      ),
    ).toBeUndefined();
    engine.state.players.p1!.afterlife = null;

    // 2. 活跃 PVP 拦截 move / take 等互斥指令，放行 pvpAction / say / look
    expect(
      engine.dispatch({
        type: 'challengePlayer',
        playerId: 'p1',
        targetPlayerId: 'p2',
        mode: 'spar',
      }).ok,
    ).toBe(true);
    const battleId = getPvpView(engine, 'p1').outgoingInvite!.battleId;
    expect(engine.dispatch({ type: 'acceptChallenge', playerId: 'p2', battleId }).ok).toBe(true);

    const blockedMove = engine.dispatch({ type: 'move', playerId: 'p1', dir: '东' });
    expect(blockedMove.ok).toBe(false);
    if (!blockedMove.ok) {
      expect(blockedMove.error).toContain('比武切磋');
    }

    expect(
      checkCommandStateGuard(
        { type: 'pvpAction', playerId: 'p1', action: 'attack' },
        engine.state,
        'p1',
      ),
    ).toBeUndefined();
    expect(
      checkCommandStateGuard(
        { type: 'say', playerId: 'p1', text: '承让' },
        engine.state,
        'p1',
      ),
    ).toBeUndefined();
  });

  test('safe_zone 禁止生死对决但允许切磋；婉拒应清理 pending 邀战', () => {
    const bundle = createPvpTestBundle();
    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '甲',
      seed: 3,
    });
    const engine = new Engine(bundle, state);
    engine.attachPlayer(createPlayerState(bundle, { playerId: 'p2', playerName: '乙' }));

    const realInSafe = engine.dispatch({
      type: 'challengePlayer',
      playerId: 'p1',
      targetPlayerId: 'p2',
      mode: 'real',
    });
    expect(realInSafe.ok).toBe(false);
    if (!realInSafe.ok) {
      expect(realInSafe.error).toContain('安全清修之地');
    }

    const sparRes = engine.dispatch({
      type: 'challengePlayer',
      playerId: 'p1',
      targetPlayerId: 'p2',
      mode: 'spar',
    });
    expect(sparRes.ok).toBe(true);
    const p2View = getPvpView(engine, 'p2');
    expect(p2View.incomingInvites).toHaveLength(1);

    const declineRes = engine.dispatch({
      type: 'declineChallenge',
      playerId: 'p2',
      battleId: p2View.incomingInvites[0]!.battleId,
    });
    expect(declineRes.ok).toBe(true);
    expect(getPvpView(engine, 'p2').incomingInvites).toHaveLength(0);
    expect(Object.keys(engine.state.pvpBattles ?? {})).toHaveLength(0);
  });

  test('双人实时 PVP 并发定招、replay 回放记录、单方先退场与断线自动判负', () => {
    const bundle = createPvpTestBundle();
    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '甲',
      seed: 42,
    });
    const engine = new Engine(bundle, state);
    engine.attachPlayer(createPlayerState(bundle, { playerId: 'p2', playerName: '乙' }));

    // 装备兵器、移动到演武坪并发起切磋
    engine.dispatch({ type: 'equip', playerId: 'p1', item: 'item.sword' });
    engine.dispatch({ type: 'move', playerId: 'p1', dir: '东' });
    engine.dispatch({ type: 'move', playerId: 'p2', dir: '东' });
    engine.dispatch({
      type: 'challengePlayer',
      playerId: 'p1',
      targetPlayerId: 'p2',
      mode: 'spar',
    });
    const battleId = getPvpView(engine, 'p2').incomingInvites[0]!.battleId;
    engine.dispatch({ type: 'acceptChallenge', playerId: 'p2', battleId });

    // p1 先出招 -> waitingForOpponent 为 true；重复提交被拦截
    expect(
      engine.dispatch({
        type: 'pvpAction',
        playerId: 'p1',
        action: 'skill',
        moveId: 'move.burst',
      }).ok,
    ).toBe(true);
    expect(getPvpView(engine, 'p1').activeBattle?.waitingForOpponent).toBe(true);
    expect(getPvpView(engine, 'p2').activeBattle?.waitingForOpponent).toBe(false);
    expect(
      engine.dispatch({ type: 'pvpAction', playerId: 'p1', action: 'attack' }).ok,
    ).toBe(false);

    // p2 出招 -> 同步推进回合 1 并写入 replay
    expect(
      engine.dispatch({ type: 'pvpAction', playerId: 'p2', action: 'defend' }).ok,
    ).toBe(true);
    const v1AfterTurn1 = getPvpView(engine, 'p1').activeBattle!;
    expect(v1AfterTurn1.combat.turn).toBe(1);
    expect(v1AfterTurn1.waitingForOpponent).toBe(false);
    expect(v1AfterTurn1.replay).toHaveLength(1);
    expect(v1AfterTurn1.replay[0]!.turn).toBe(1);

    // p2 认负撤退，p1 先不退场仍可查看回放，p1 再退场后战局彻底清理
    expect(
      engine.dispatch({ type: 'pvpAction', playerId: 'p2', action: 'flee' }).ok,
    ).toBe(true);
    expect(engine.dispatch({ type: 'closePvp', playerId: 'p2' }).ok).toBe(true);
    expect(getPvpView(engine, 'p2').activeBattle).toBeNull();
    expect(getPvpView(engine, 'p1').activeBattle?.replay).toHaveLength(1);
    expect(engine.dispatch({ type: 'closePvp', playerId: 'p1' }).ok).toBe(true);
    expect(Object.keys(engine.state.pvpBattles ?? {})).toHaveLength(0);

    // 第二局验证 detachPlayer 断线自动判负清场
    engine.dispatch({
      type: 'challengePlayer',
      playerId: 'p1',
      targetPlayerId: 'p2',
      mode: 'spar',
    });
    const battleId2 = getPvpView(engine, 'p2').incomingInvites[0]!.battleId;
    engine.dispatch({ type: 'acceptChallenge', playerId: 'p2', battleId: battleId2 });
    engine.detachPlayer('p2');
    const v1Disconnect = getPvpView(engine, 'p1').activeBattle!;
    expect(v1Disconnect.combat.outcome).toBe('victory');
    expect(v1Disconnect.outcomeText).toContain('暂别江湖');
  });
});
