import {
  Engine,
  type WorldBundle,
  createNewGame,
  getPlayerView,
  getStat,
  loadSave,
  serializeSave,
} from '../src';

function createStatusBundle(): WorldBundle {
  return {
    manifest: {
      id: 'm12-status-test',
      name: 'M12 状态测试界',
      version: '1.0.0',
      engineVersion: '1',
      currencyStat: '银两',
      start: {
        room: 'room.square',
        stats: { 气血: 100, 内力: 80, 臂力: 10, 根骨: 10, 身法: 10, 悟性: 10, 潜能: 30, 银两: 100 },
        items: [{ item: 'item.sword', count: 1 }],
        skills: [{ skill: 'skill.sword', level: 1, equip: true }],
      },
      stats: [
        { id: '臂力', name: '臂力', kind: 'base', default: 10 },
        { id: '根骨', name: '根骨', kind: 'base', default: 10 },
        { id: '身法', name: '身法', kind: 'base', default: 10 },
        { id: '悟性', name: '悟性', kind: 'base', default: 10 },
        { id: '气血', name: '气血', kind: 'resource', max: '根骨 * 10' },
        { id: '内力', name: '内力', kind: 'resource', max: '80' },
        { id: '攻击', name: '攻击', kind: 'derived', formula: '臂力 * 2' },
        { id: '潜能', name: '潜能', kind: 'base', default: 0, min: 0 },
        { id: '银两', name: '银两', kind: 'base', default: 0, min: 0 },
      ],
      equipmentSlots: [{ id: 'weapon', name: '兵器' }],
      combat: {
        hpStat: '气血',
        energyStat: '内力',
        attackStat: '攻击',
        weaponSlot: 'weapon',
        defaultWeaponType: 'unarmed',
      },
      skillSlots: [{ id: 'weapon', name: '兵器武学', kind: 'weapon' }],
      skillSystem: {
        comprehendStat: '潜能',
        comprehendCost: 10,
        comprehendXp: 30,
      },
      progression: {
        realms: [
          { id: 'realm.1', name: '初入门', description: '起始' },
          { id: 'realm.2', name: '小成', description: '二阶' },
        ],
      },
      statusEffects: [
        {
          id: 'status.weakened',
          name: '重伤虚弱',
          description: '经脉受创，全属性 -20%。',
          severity: 'debuff',
          durationTicks: 600,
          blockedActions: ['combat_real', 'breakthrough', 'practice', 'comprehend'],
          blockedMessage: '重伤虚弱中无法强行练武破境或生死战，请找郎中诊治。',
          cureHint: '找郎中花 30 两诊治或等待 10 分钟恢复',
          modifiers: [
            { stat: '臂力', mul: -0.2 },
            { stat: '根骨', mul: -0.2 },
            { stat: '身法', mul: -0.2 },
            { stat: '悟性', mul: -0.2 },
          ],
        },
      ],
      lifecycle: {
        afterlife: {
          realmName: '鬼门关',
          realmIntro: '生死由命',
          reviveOptions: [
            {
              id: 'revive_square',
              label: '借尸还魂',
              description: '陷入 10 分钟重伤虚弱',
              mode: 'revive',
              room: 'room.square',
              hpRatio: 0.65,
              energyRatio: 0.5,
              applyStatus: { status: 'status.weakened', durationTicks: 600 },
            },
          ],
        },
      },
      time: { ticksPerHour: 60, hourNames: ['子'], startHour: 0 },
      globalFlags: [],
      idRenames: {},
      plugins: [],
    },
    areas: { 'area.1': { id: 'area.1', name: '试炼镇' } },
    rooms: {
      'room.square': {
        id: 'room.square',
        area: 'area.1',
        name: '广场',
        description: '中央广场。',
        exits: [],
        items: [],
        npcs: ['npc.doctor', 'npc.bandit'],
      },
    },
    items: {
      'item.sword': {
        id: 'item.sword',
        name: '木剑',
        description: '练功木剑',
        stackable: false,
        maxStack: 1,
        slot: 'weapon',
        weaponType: 'sword',
        modifiers: [],
        consumable: false,
        value: 10,
        tags: [],
      },
    },
    npcs: {
      'npc.doctor': {
        id: 'npc.doctor',
        name: '坐堂郎中',
        description: '医者',
        actions: [
          {
            id: 'cure_weakness',
            label: '诊治重伤虚弱（30两）',
            visibleIf: { type: 'hasStatus', status: 'status.weakened' },
            effects: [
              {
                type: 'if',
                cond: { type: 'stat', stat: '银两', gte: 30 },
                then: [
                  { type: 'addStat', stat: '银两', amount: -30 },
                  { type: 'clearStatus', status: 'status.weakened' },
                ],
                else: [{ type: 'text', text: '银两不足' }],
              },
            ],
          },
        ],
      },
      'npc.bandit': {
        id: 'npc.bandit',
        name: '路霸',
        description: '恶徒',
        combat: {
          hp: 100,
          attack: 12,
          sparAllowed: true,
          hostile: true,
          moves: [
            {
              id: 'b_hit',
              name: '乱刀',
              minLevel: 1,
              type: 'attack',
              power: 1,
              anim: 'slash',
              text: '砍来',
            },
          ],
        },
      },
    },
    skills: {
      'skill.sword': {
        id: 'skill.sword',
        name: '松风剑法',
        slot: 'weapon',
        weaponTypes: ['sword'],
        description: '剑招',
        maxLevel: 20,
        moves: [],
      },
    },
    dialogues: {},
    quests: {},
    clues: {},
    events: {},
  };
}

describe('M12 死亡 10 分钟虚弱惩罚、郎中治疗与时间消退', () => {
  test('借尸还魂陷入 600 ticks 重伤虚弱：五维与攻击下降 20%、禁止生死战/练武/破境，找郎中付费可立愈', () => {
    const bundle = createStatusBundle();
    const state = createNewGame(bundle, { playerId: 'p1', playerName: '少侠', seed: 1 });
    const engine = new Engine(bundle, state, { debug: true });

    // 测试 hasEquipped 条件在未装备前拦截、装备后通过
    expect(engine.dispatch({ type: 'equip', playerId: 'p1', item: 'item.sword' }).ok).toBe(true);
    expect(getStat(bundle, state.players.p1!, '臂力')).toBe(10);
    expect(getStat(bundle, state.players.p1!, '攻击')).toBe(20);

    // 模拟实战陨落并选择借尸还魂
    expect(engine.dispatch({ type: 'debug.enterAfterlife', playerId: 'p1' }).ok).toBe(true);
    expect(
      engine.dispatch({
        type: 'resolveAfterlife',
        playerId: 'p1',
        optionId: 'revive_square',
      }).ok,
    ).toBe(true);

    // 全属性 -20%，攻击从 20 降至 16，状态剩余 600 ticks
    expect(getStat(bundle, state.players.p1!, '臂力')).toBe(8);
    expect(getStat(bundle, state.players.p1!, '攻击')).toBe(16);
    const pvWeak = getPlayerView(engine, 'p1');
    expect(pvWeak.statuses).toHaveLength(1);
    expect(pvWeak.statuses[0]).toMatchObject({
      id: 'status.weakened',
      name: '重伤虚弱',
      remainingTicks: 600,
    });

    // 受限行为被拦截：实战搏杀、练武、参悟、破境均不可，但切磋(spar)允许
    expect(
      engine.dispatch({ type: 'startCombat', playerId: 'p1', npc: 'npc.bandit', mode: 'real' }).ok,
    ).toBe(false);
    expect(
      engine.dispatch({ type: 'practiceSkill', playerId: 'p1', skill: 'skill.sword' }).ok,
    ).toBe(false);
    expect(
      engine.dispatch({ type: 'comprehendSkill', playerId: 'p1', skill: 'skill.sword' }).ok,
    ).toBe(false);
    expect(
      engine.dispatch({ type: 'breakthrough', playerId: 'p1' }).ok,
    ).toBe(false);

    // 找郎中花 30 两治疗，立即恢复全属性
    expect(
      engine.dispatch({
        type: 'npcAction',
        playerId: 'p1',
        npc: 'npc.doctor',
        action: 'cure_weakness',
      }).ok,
    ).toBe(true);
    expect(state.players.p1!.stats['银两']).toBe(70);
    expect(getPlayerView(engine, 'p1').statuses).toEqual([]);
    expect(getStat(bundle, state.players.p1!, '臂力')).toBe(10);
    expect(getStat(bundle, state.players.p1!, '攻击')).toBe(20);
    expect(
      engine.dispatch({ type: 'practiceSkill', playerId: 'p1', skill: 'skill.sword' }).ok,
    ).toBe(true);
  });

  test('重伤虚弱随时间流逝 600 ticks 自动痊愈，且旧存档无 statuses 可无警告兼容加载', () => {
    const bundle = createStatusBundle();
    const state = createNewGame(bundle, { playerId: 'p1', playerName: '旅者', seed: 2 });
    const engine = new Engine(bundle, state, { debug: true });

    engine.dispatch({ type: 'debug.enterAfterlife', playerId: 'p1' });
    engine.dispatch({ type: 'resolveAfterlife', playerId: 'p1', optionId: 'revive_square' });
    expect(getPlayerView(engine, 'p1').statuses[0]?.remainingTicks).toBe(600);

    // 流逝 300 ticks：还剩 300 秒，仍处于虚弱
    engine.dispatch({ type: 'tick', ticks: 300 });
    expect(getPlayerView(engine, 'p1').statuses[0]?.remainingTicks).toBe(300);

    // 验证旧存档无 statuses 字段向后兼容
    const rawSave = JSON.parse(serializeSave(state, { savedAt: 1000 }));
    delete rawSave.state.players.p1.statuses;
    const loadedOld = loadSave(JSON.stringify(rawSave), bundle);
    expect(loadedOld.warnings).toEqual([]);
    expect(loadedOld.state.players.p1?.statuses).toEqual({});

    // 再流逝 300 ticks（满 600 ticks = 10 分钟）：自动痊愈恢复属性
    engine.dispatch({ type: 'tick', ticks: 300 });
    expect(getPlayerView(engine, 'p1').statuses).toEqual([]);
    expect(getStat(bundle, state.players.p1!, '臂力')).toBe(10);
    expect(
      engine.dispatch({ type: 'breakthrough', playerId: 'p1' }).ok,
    ).toBe(true);
  });
});
