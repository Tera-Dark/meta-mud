import {
  Engine,
  createNewGame,
  getCombatView,
  getPlayerView,
  loadSave,
  rollBirthStats,
  serializeSave,
  type WorldBundle,
} from '../src';

function createLifecycleBundle(): WorldBundle {
  return {
    manifest: {
      id: 'lifecycle-test',
      name: '轮回测试界',
      version: '1.0.0',
      engineVersion: '1',
      start: {
        room: 'room.hub',
        items: [{ item: 'item.herb', count: 1 }],
        skills: [{ skill: 'skill.strike', level: 2, equip: true }],
      },
      stats: [
        { id: '力道', name: '力道', kind: 'base', default: 10, min: 1 },
        { id: '体魄', name: '体魄', kind: 'base', default: 10, min: 1 },
        { id: '灵巧', name: '灵巧', kind: 'base', default: 10, min: 1 },
        { id: '历练', name: '历练', kind: 'base', default: 5, min: 0 },
        { id: '生命', name: '生命', kind: 'resource', max: '60 + 体魄 * 3' },
        { id: '体力', name: '体力', kind: 'resource', max: '50' },
        { id: '攻击', name: '攻击', kind: 'derived', formula: '力道 * 2' },
        { id: '防御', name: '防御', kind: 'derived', formula: '体魄' },
        { id: '银币', name: '银币', kind: 'base', default: 50, min: 0 },
      ],
      equipmentSlots: [{ id: 'weapon', name: '主手' }],
      skillSlots: [{ id: 'unarmed', name: '徒手', kind: 'unarmed' }],
      currencyStat: '银币',
      combat: {
        hpStat: '生命',
        energyStat: '体力',
        attackStat: '攻击',
        defenseStat: '防御',
        dodgeStat: '灵巧',
        weaponSlot: 'weapon',
        defaultWeaponType: 'unarmed',
      },
      time: { ticksPerHour: 10, hourNames: ['昼', '夜'], startHour: 0 },
      globalFlags: [],
      idRenames: {},
      plugins: [],
      lifecycle: {
        birth: {
          realmName: '幽冥轮回司',
          realmIntro: '重掷禀赋并择出身。',
          identities: ['行者', '游子'],
          rollStats: [
            { stat: '力道', min: 8, max: 15 },
            { stat: '体魄', min: 8, max: 15 },
            { stat: '灵巧', min: 8, max: 15 },
          ],
          rollPool: { minTotal: 30, maxTotal: 38 },
          maxTalents: 1,
          origins: [
            {
              id: 'orig.guard',
              name: '护卫出身',
              description: '精于守御',
              statBonuses: { 力道: 2, 体魄: 1 },
              items: [{ item: 'item.token', count: 1 }],
              flags: { guard_born: true },
            },
          ],
          talents: [
            {
              id: 'tal.strong',
              name: '巨力天赋',
              description: '力道额外提升',
              statBonuses: { 力道: 3 },
            },
          ],
        },
        afterlife: {
          realmName: '鬼门关',
          realmIntro: '选择还魂或转世。',
          reviveOptions: [
            {
              id: 'opt.revive',
              label: '借魂还阳',
              description: '回到中心厅',
              mode: 'revive',
              room: 'room.hub',
              hpRatio: 0.5,
              energyRatio: 0.4,
              statPenalties: { 历练: 2 },
            },
            {
              id: 'opt.reincarnate',
              label: '转世重修',
              description: '重新做人',
              mode: 'reincarnate',
              keepInventory: false,
              keepSkills: true,
            },
          ],
        },
      },
    },
    rooms: {
      'room.hub': {
        id: 'room.hub',
        area: 'area.core',
        name: '中心厅',
        description: '广场中心。',
        exits: [{ dir: '东', to: 'room.arena' }],
        items: [],
        npcs: [],
      },
      'room.arena': {
        id: 'room.arena',
        area: 'area.core',
        name: '试炼场',
        description: '高危试炼地。',
        exits: [{ dir: '西', to: 'room.hub' }],
        items: [],
        npcs: ['npc.boss'],
      },
    },
    areas: { 'area.core': { id: 'area.core', name: '核心域' } },
    items: {
      'item.herb': {
        id: 'item.herb',
        name: '药草',
        description: '回血。',
        stackable: true,
        maxStack: 99,
        consumable: true,
        value: 5,
        tags: [],
        modifiers: [],
      },
      'item.token': {
        id: 'item.token',
        name: '出身徽章',
        description: '出身信物。',
        stackable: false,
        maxStack: 1,
        consumable: false,
        value: 0,
        tags: [],
        modifiers: [],
      },
    },
    skills: {
      'skill.strike': {
        id: 'skill.strike',
        name: '基础拳',
        slot: 'unarmed',
        weaponTypes: ['unarmed'],
        description: '拳脚。',
        maxLevel: 10,
        moves: [
          {
            id: 'm1',
            name: '平击',
            minLevel: 1,
            type: 'attack',
            power: 1,
            anim: 'palm',
            text: '出拳！',
          },
        ],
      },
    },
    npcs: {
      'npc.boss': {
        id: 'npc.boss',
        name: '铁傀儡',
        description: '一拳秒杀新人的强敌。',
        combat: {
          hp: 500,
          attack: 300,
          defense: 50,
          dodge: 0,
          sparAllowed: false,
          moves: [
            {
              id: 'boss_hit',
              name: '重锤',
              minLevel: 1,
              type: 'attack',
              power: 2,
              hitBonus: 1,
              anim: 'heavy',
              text: '铁拳轰下！',
            },
          ],
        },
      },
    },
  };
}

describe('轮回诞生掷骰与往生境死亡系统', () => {
  test('rollBirthStats 具有完全确定性并严格受限于单项上下限与总池范围', () => {
    const bundle = createLifecycleBundle();
    const r1 = rollBirthStats(bundle, 12345);
    const r2 = rollBirthStats(bundle, 12345);
    expect(r1).toEqual(r2);
    expect(r1.total).toBeGreaterThanOrEqual(30);
    expect(r1.total).toBeLessThanOrEqual(38);
    for (const v of Object.values(r1.stats)) {
      expect(v).toBeGreaterThanOrEqual(8);
      expect(v).toBeLessThanOrEqual(15);
    }
  });

  test('createNewGame 叠加掷骰属性、出身、天赋加成及出身物品并写入 profile', () => {
    const bundle = createLifecycleBundle();
    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '阿青',
      seed: 9,
      identity: '行者',
      originId: 'orig.guard',
      talentIds: ['tal.strong'],
      rolledStats: { 力道: 12, 体魄: 11, 灵巧: 10 },
    });
    const engine = new Engine(bundle, state);
    const pv = getPlayerView(engine, 'p1');

    // 力道: 12 + 2(护卫) + 3(巨力) = 17
    expect(pv.stats.find((s) => s.id === '力道')?.value).toBe(17);
    // 体魄: 11 + 1(护卫) = 12
    expect(pv.stats.find((s) => s.id === '体魄')?.value).toBe(12);
    // 生命 max = 60 + 12*3 = 96
    expect(pv.stats.find((s) => s.id === '生命')?.max).toBe(96);
    expect(pv.inventory.some((i) => i.item === 'item.token')).toBe(true);
    expect(state.players.p1?.flags.guard_born).toBe(true);
    expect(pv.profile?.originName).toBe('护卫出身');
    expect(pv.profile?.talentNames).toEqual(['巨力天赋']);
    expect(pv.profile?.reincarnationCount).toBe(1);
  });

  test('实战战败自动进入往生境，支持借魂还阳扣属性恢复与转世重修开启第 2 世', () => {
    const bundle = createLifecycleBundle();
    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '行者甲',
      seed: 17,
      originId: 'orig.guard',
      rolledStats: { 力道: 10, 体魄: 10, 灵巧: 10 },
    });
    const engine = new Engine(bundle, state);
    engine.dispatch({ type: 'move', playerId: 'p1', dir: '东' });
    engine.dispatch({ type: 'startCombat', playerId: 'p1', npc: 'npc.boss', mode: 'real' });
    engine.dispatch({ type: 'combatTurn', playerId: 'p1', action: 'attack' });

    const cv = getCombatView(engine, 'p1');
    expect(cv?.outcome).toBe('defeat');
    engine.dispatch({ type: 'closeCombat', playerId: 'p1' });

    const pvDead = getPlayerView(engine, 'p1');
    expect(pvDead.afterlife?.active).toBe(true);
    expect(pvDead.afterlife?.cause).toContain('铁傀儡');
    expect(pvDead.profile?.deathCount).toBe(1);

    // 1) 选择借魂还阳
    const revRes = engine.dispatch({
      type: 'resolveAfterlife',
      playerId: 'p1',
      optionId: 'opt.revive',
    });
    expect(revRes.ok).toBe(true);
    const pvRevived = getPlayerView(engine, 'p1');
    expect(pvRevived.afterlife).toBeNull();
    expect(pvRevived.room).toBe('room.hub');
    expect(pvRevived.stats.find((s) => s.id === '历练')?.value).toBe(3);

    // 2) 调试再入往生境，测试转世重修（第 2 世）
    engine.setDebug(true);
    expect(
      engine.dispatch({ type: 'debug.enterAfterlife', playerId: 'p1', cause: '试炼陨落' }).ok,
    ).toBe(true);
    expect(getPlayerView(engine, 'p1').afterlife?.active).toBe(true);

    const reincRes = engine.dispatch({
      type: 'resolveAfterlife',
      playerId: 'p1',
      optionId: 'opt.reincarnate',
      rebirth: {
        playerName: '转世乙',
        identity: '游子',
        talentIds: ['tal.strong'],
        rolledStats: { 力道: 14, 体魄: 12, 灵巧: 11 },
      },
    });
    expect(reincRes.ok).toBe(true);

    const pvReborn = getPlayerView(engine, 'p1');
    expect(pvReborn.name).toBe('转世乙');
    expect(pvReborn.afterlife).toBeNull();
    expect(pvReborn.profile?.reincarnationCount).toBe(2);
    expect(pvReborn.profile?.deathCount).toBe(2);
    expect(pvReborn.stats.find((s) => s.id === '力道')?.value).toBe(17); // 14 + 3
  });

  test('旧存档（无 profile/afterlife 字段）宽容加载 0 警告', () => {
    const bundle = createLifecycleBundle();
    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '老玩家',
      seed: 1,
    });
    const raw = JSON.parse(serializeSave(state, { savedAt: 1000 }));
    delete raw.state.players.p1.profile;
    delete raw.state.players.p1.afterlife;

    const loaded = loadSave(JSON.stringify(raw), bundle);
    expect(loaded.warnings).toEqual([]);
    expect(loaded.state.players.p1?.afterlife).toBeNull();
  });
});
