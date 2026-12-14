import {
  Engine,
  createNewGame,
  getCombatView,
  getRoomView,
  getSkillView,
  getStat,
  loadSave,
  serializeSave,
  type WorldBundle,
} from '../src';

function createCombatBundle(): WorldBundle {
  return {
    manifest: {
      id: 'combat-test',
      name: '比武测试世界',
      version: '1.0.0',
      engineVersion: '1',
      start: {
        room: 'room.safe',
        items: [
          { item: 'item.sword', count: 1 },
          { item: 'item.sabre', count: 1 },
          { item: 'item.pill', count: 2 },
        ],
        skills: [
          { skill: 'skill.fist', level: 1, equip: true },
          { skill: 'skill.sword', level: 1, equip: true },
        ],
      },
      stats: [
        { id: 'str', name: '臂力', kind: 'base', default: 8 },
        { id: 'agi', name: '身法', kind: 'base', default: 6 },
        { id: 'con', name: '根骨', kind: 'base', default: 6 },
        { id: 'atk', name: '攻击', kind: 'derived', formula: 'str * 2 + agi' },
        { id: 'hp', name: '气血', kind: 'resource', max: '120' },
        { id: 'mp', name: '内力', kind: 'resource', max: '80' },
      ],
      equipmentSlots: [{ id: 'weapon', name: '兵器' }],
      combat: {
        hpStat: 'hp',
        energyStat: 'mp',
        attackStat: 'atk',
        dodgeStat: 'agi',
        defenseStat: 'con',
        weaponSlot: 'weapon',
        defaultWeaponType: 'unarmed',
      },
      skillSlots: [
        { id: 'weapon', name: '兵器武学', kind: 'weapon' },
        { id: 'unarmed', name: '拳脚功夫', kind: 'unarmed' },
      ],
      time: {
        ticksPerHour: 60,
        hourNames: ['子', '丑'],
        startHour: 0,
      },
      globalFlags: [],
      idRenames: {},
      plugins: [],
    },
    rooms: {
      'room.yard': {
        id: 'room.yard',
        name: '演武场',
        area: 'area.town',
        description: '青石演武场。',
        exits: [],
        items: [],
        npcs: ['npc.spar', 'npc.boss'],
      },
      'room.safe': {
        id: 'room.safe',
        name: '厢房',
        area: 'area.town',
        description: '休息厢房。',
        exits: [],
        items: [],
        npcs: [],
      },
    },
    areas: {
      'area.town': { id: 'area.town', name: '武馆' },
    },
    items: {
      'item.sword': {
        id: 'item.sword',
        name: '青锋剑',
        description: '一柄利剑。',
        slot: 'weapon',
        weaponType: 'sword',
        stackable: false,
        maxStack: 1,
        consumable: false,
        value: 30,
        tags: [],
        modifiers: [{ stat: 'atk', add: 4 }],
      },
      'item.sabre': {
        id: 'item.sabre',
        name: '厚背单刀',
        description: '一柄单刀。',
        slot: 'weapon',
        weaponType: 'blade',
        stackable: false,
        maxStack: 1,
        consumable: false,
        value: 40,
        tags: [],
        modifiers: [{ stat: 'atk', add: 5 }],
      },
      'item.pill': {
        id: 'item.pill',
        name: '回血丹',
        description: '恢复气血。',
        stackable: true,
        maxStack: 99,
        consumable: true,
        value: 10,
        tags: [],
        modifiers: [],
        use: [{ type: 'addStat', stat: 'hp', amount: 40 }],
      },
    },
    skills: {
      'skill.fist': {
        id: 'skill.fist',
        name: '长拳',
        slot: 'unarmed',
        weaponTypes: ['unarmed'],
        description: '基础拳脚。',
        maxLevel: 50,
        modifiers: [{ stat: 'atk', addPerTier: 2, tierLevels: 10 }],
        moves: [
          {
            id: 'move.fist_hit',
            name: '直拳',
            minLevel: 1,
            type: 'attack',
            power: 1,
            anim: 'palm',
            text: '直拳击出！',
          },
        ],
      },
      'skill.sword': {
        id: 'skill.sword',
        name: '流云剑',
        slot: 'weapon',
        weaponTypes: ['sword'],
        description: '剑法。',
        maxLevel: 50,
        modifiers: [{ stat: 'atk', addPerTier: 5, tierLevels: 10 }],
        moves: [
          {
            id: 'move.sword_slash',
            name: '斜削',
            minLevel: 1,
            type: 'attack',
            power: 1.1,
            anim: 'slash',
            text: '挥剑斜削！',
          },
          {
            id: 'move.sword_finisher',
            name: '云散苍穹',
            minLevel: 1,
            type: 'active',
            power: 1.8,
            cost: 20,
            cooldown: 2,
            anim: 'thrust',
            text: '一剑贯日刺出！',
          },
        ],
      },
      'skill.blade': {
        id: 'skill.blade',
        name: '破浪刀',
        slot: 'weapon',
        weaponTypes: ['blade'],
        description: '刀法。',
        maxLevel: 50,
        moves: [
          {
            id: 'move.blade_chop',
            name: '劈浪',
            minLevel: 1,
            type: 'attack',
            power: 1.2,
            anim: 'heavy',
            text: '单刀猛劈！',
          },
        ],
      },
    },
    npcs: {
      'npc.spar': {
        id: 'npc.spar',
        name: '陪练弟子',
        description: '笑眯眯的陪练弟子。',
        combat: {
          hp: 45,
          energy: 30,
          attack: 8,
          defense: 2,
          dodge: 1,
          weaponType: 'staff',
          weaponName: '白蜡木棍',
          skillName: '入门棍法',
          sparAllowed: true,
          moves: [
            {
              id: 'spar_poke',
              name: '撩棍',
              minLevel: 1,
              type: 'attack',
              power: 1,
              anim: 'sweep',
              text: '陪练弟子横棍撩来！',
            },
          ],
        },
      },
      'npc.boss': {
        id: 'npc.boss',
        name: '铁面强徒',
        description: '凶悍的江湖悍匪。',
        combat: {
          hp: 999,
          energy: 100,
          attack: 160,
          defense: 50,
          dodge: 0,
          weaponType: 'blade',
          weaponName: '鬼头刀',
          skillName: '恶煞刀法',
          sparAllowed: false,
          hostile: true,
          moves: [
            {
              id: 'boss_chop',
              name: '重斩',
              minLevel: 1,
              type: 'attack',
              power: 1.5,
              anim: 'heavy',
              text: '强徒重刀劈下！',
            },
          ],
          onVictory: [{ type: 'setFlag', flag: 'boss_won', value: true }],
          onDefeat: [{ type: 'setFlag', flag: 'boss_lost', value: true }],
        },
      },
    },
    dialogues: {},
    quests: {},
    clues: {},
    events: {},
  };
}

describe('M3 武学、武器模板适配与回合制战斗引擎', () => {
  test('practiceSkill 无每日次数限制且按层数提供被动属性加成', () => {
    const bundle = createCombatBundle();
    const state = createNewGame(bundle, { playerId: 'p1', playerName: '少侠', seed: 1 });
    const engine = new Engine(bundle, state);

    const atkBefore = getStat(bundle, state.players.p1!, 'atk');
    for (let i = 0; i < 100; i++) {
      const res = engine.dispatch({ type: 'practiceSkill', playerId: 'p1', skill: 'skill.sword' });
      expect(res.ok).toBe(true);
    }

    const levelAfter = state.players.p1!.skills['skill.sword']!.level;
    expect(levelAfter).toBeGreaterThanOrEqual(10);
    // 10 级达成 1 层，流云剑每 10 级 +5 攻击
    const atkAfter = getStat(bundle, state.players.p1!, 'atk');
    expect(atkAfter - atkBefore).toBeGreaterThanOrEqual(5);
  });

  test('武器模板决定临敌武学适配（空手→拳脚，装备剑→剑法，换刀但未配刀法→回退或提示不合）', () => {
    const bundle = createCombatBundle();
    const state = createNewGame(bundle, { playerId: 'p1', playerName: '少侠', seed: 2 });
    const engine = new Engine(bundle, state);

    // 初始空手 -> 使用拳脚
    let view = getSkillView(engine, 'p1');
    expect(view.currentWeaponType).toBe('unarmed');
    expect(view.activeCombatSkillName).toBe('长拳');

    // 装备剑 -> 使用流云剑
    expect(engine.dispatch({ type: 'equip', playerId: 'p1', item: 'item.sword' }).ok).toBe(true);
    view = getSkillView(engine, 'p1');
    expect(view.currentWeaponType).toBe('sword');
    expect(view.activeCombatSkillName).toBe('流云剑');

    // 换装备刀，但已激发流云剑(sword)不匹配 -> 回退至基础攻势(流云剑 matchesCurrentWeapon 为 false)
    expect(engine.dispatch({ type: 'equip', playerId: 'p1', item: 'item.sabre' }).ok).toBe(true);
    view = getSkillView(engine, 'p1');
    expect(view.currentWeaponType).toBe('blade');
    const swordSkill = view.learned.find((s) => s.id === 'skill.sword');
    expect(swordSkill?.matchesCurrentWeapon).toBe(false);
  });

  test('切磋（spar）不死保留 1 血、主动绝招冷却与耗内、服药防御与战斗确定性', () => {
    const bundle = createCombatBundle();
    const runBattle = (seed: number) => {
      const state = createNewGame(bundle, { playerId: 'p1', playerName: '剑客', seed });
      state.players.p1!.room = 'room.yard';
      const engine = new Engine(bundle, state);
      engine.dispatch({ type: 'equip', playerId: 'p1', item: 'item.sword' });

      const roomView = getRoomView(engine, 'p1');
      expect(roomView.npcs.find((n) => n.id === 'npc.spar')).toMatchObject({
        canSpar: true,
        canFight: false,
        enemyWeaponType: 'staff',
      });
      expect(roomView.npcs.find((n) => n.id === 'npc.boss')).toMatchObject({
        canSpar: false,
        canFight: true,
        enemyWeaponType: 'blade',
      });

      expect(engine.dispatch({ type: 'startCombat', playerId: 'p1', npc: 'npc.spar', mode: 'spar' }).ok).toBe(true);

      // 释放主动绝招 -> 消耗 20 内力并进入冷却
      const mpBefore = getStat(bundle, state.players.p1!, 'mp');
      expect(
        engine.dispatch({ type: 'combatTurn', playerId: 'p1', action: 'skill', moveId: 'move.sword_finisher' }).ok,
      ).toBe(true);
      expect(getStat(bundle, state.players.p1!, 'mp')).toBe(mpBefore - 20);

      let cView = getCombatView(engine, 'p1');
      expect(cView?.active).toBe(true);
      expect(cView?.player.weaponType).toBe('sword');
      expect(cView?.enemy.weaponType).toBe('staff');
      if (cView?.outcome === 'ongoing') {
        expect(cView.activeMoves[0]?.cooldownLeft).toBeGreaterThan(0);
        // 冷却中不可再发
        const failCd = engine.dispatch({
          type: 'combatTurn',
          playerId: 'p1',
          action: 'skill',
          moveId: 'move.sword_finisher',
        });
        expect(failCd.ok).toBe(false);

        // 防御
        expect(engine.dispatch({ type: 'combatTurn', playerId: 'p1', action: 'defend' }).ok).toBe(true);
      }

      // 持续普攻直至击败陪练
      let guard = 0;
      while (engine.state.players.p1!.combat?.outcome === 'ongoing' && guard < 20) {
        engine.dispatch({ type: 'combatTurn', playerId: 'p1', action: 'attack' });
        guard++;
      }
      cView = getCombatView(engine, 'p1');
      expect(cView?.outcome).toBe('victory');
      expect(engine.dispatch({ type: 'closeCombat', playerId: 'p1' }).ok).toBe(true);
      return state.players.p1!.log.map((l) => l.text);
    };

    // 相同随机种子产生完全一致的战斗轨迹
    expect(runBattle(99)).toEqual(runBattle(99));
  });

  test('实战败北（real defeat）触发 onDefeat 效果、回到起始房间并恢复气血', () => {
    const bundle = createCombatBundle();
    const state = createNewGame(bundle, { playerId: 'p1', playerName: '少侠', seed: 5 });
    state.players.p1!.room = 'room.yard';
    const engine = new Engine(bundle, state);

    expect(engine.dispatch({ type: 'startCombat', playerId: 'p1', npc: 'npc.boss', mode: 'real' }).ok).toBe(true);
    let guard = 0;
    while (state.players.p1!.combat?.outcome === 'ongoing' && guard < 10) {
      engine.dispatch({ type: 'combatTurn', playerId: 'p1', action: 'attack' });
      guard++;
    }
    expect(state.players.p1!.combat?.outcome).toBe('defeat');
    expect(state.players.p1!.flags.boss_won).toBe(true);
    expect(engine.dispatch({ type: 'closeCombat', playerId: 'p1' }).ok).toBe(true);
    // 败北回到起始房间且气血不再为 0
    expect(state.players.p1!.room).toBe('room.safe');
    expect(getStat(bundle, state.players.p1!, 'hp')).toBeGreaterThan(0);
  });

  test('旧存档（不含 skills / equippedSkills / combat）兼容加载无警告', () => {
    const bundle = createCombatBundle();
    const state = createNewGame(bundle, { playerId: 'p1', playerName: '旧侠客', seed: 7 });
    const raw = JSON.parse(serializeSave(state, { savedAt: 1700000000 }));
    delete raw.state.players.p1.skills;
    delete raw.state.players.p1.equippedSkills;
    delete raw.state.players.p1.combat;

    const loaded = loadSave(JSON.stringify(raw), bundle);
    expect(loaded.warnings).toEqual([]);
    expect(loaded.state.players.p1?.skills).toEqual({});
    expect(loaded.state.players.p1?.combat).toBeNull();
  });

  test('战斗蓄力（chargeTurns）读条释放、玩家被破伤打断与玩家破招打断敌方大招', () => {
    const bundle = createCombatBundle();
    // 为流云剑添加需要蓄力 1 回合的强力绝招，为陪练弟子添加可被打断的蓄力大招
    bundle.skills!['skill.sword']!.moves.push({
      id: 'move.sword_charge',
      name: '剑气凝虹',
      minLevel: 1,
      type: 'active',
      power: 2.4,
      cost: 20,
      cooldown: 3,
      chargeTurns: 1,
      interruptThreshold: 12,
      anim: 'thrust',
      text: '蓄势圆满，化作长虹贯日破敌！',
    });

    // 1) 面对低攻陪练弟子：蓄力不会被打破，下回合顺利放出大招
    const state1 = createNewGame(bundle, { playerId: 'p1', playerName: '剑修', seed: 11 });
    state1.players.p1!.room = 'room.yard';
    const e1 = new Engine(bundle, state1);
    e1.dispatch({ type: 'equip', playerId: 'p1', item: 'item.sword' });
    e1.dispatch({ type: 'startCombat', playerId: 'p1', npc: 'npc.spar', mode: 'spar' });

    expect(
      e1.dispatch({ type: 'combatTurn', playerId: 'p1', action: 'skill', moveId: 'move.sword_charge' }).ok,
    ).toBe(true);
    let cv1 = getCombatView(e1, 'p1');
    expect(cv1?.playerCharge?.moveName).toBe('剑气凝虹');
    expect(cv1?.playerCharge?.turnsLeft).toBe(1);

    // 下一回合触发释放
    expect(e1.dispatch({ type: 'combatTurn', playerId: 'p1', action: 'attack' }).ok).toBe(true);
    cv1 = getCombatView(e1, 'p1');
    expect(cv1?.playerCharge).toBeNull();
    expect(cv1?.log.some((l) => l.text.includes('蓄势圆满'))).toBe(true);

    // 2) 面对高攻对手：玩家蓄力承受达到阈值伤害被打断
    bundle.npcs['npc.bruiser'] = {
      id: 'npc.bruiser',
      name: '裂石拳师',
      description: '招式刚猛的武师。',
      combat: {
        hp: 150,
        energy: 50,
        attack: 28,
        defense: 10,
        dodge: 0,
        sparAllowed: true,
        moves: [
          {
            id: 'bruiser_smash',
            name: '碎石重拳',
            minLevel: 1,
            type: 'attack',
            power: 1.5,
            hitBonus: 1,
            anim: 'heavy',
            text: '一记碎石重拳轰然而至！',
          },
        ],
      },
    };
    bundle.rooms['room.yard']!.npcs.push('npc.bruiser');

    const state2 = createNewGame(bundle, { playerId: 'p1', playerName: '剑修', seed: 15 });
    state2.players.p1!.room = 'room.yard';
    state2.players.p1!.stats['agi'] = 0;
    const e2 = new Engine(bundle, state2);
    e2.dispatch({ type: 'equip', playerId: 'p1', item: 'item.sword' });
    e2.dispatch({ type: 'startCombat', playerId: 'p1', npc: 'npc.bruiser', mode: 'spar' });
    e2.dispatch({ type: 'combatTurn', playerId: 'p1', action: 'skill', moveId: 'move.sword_charge' });
    const cv2 = getCombatView(e2, 'p1');
    expect(cv2?.playerCharge).toBeNull();
    expect(cv2?.log.some((l) => l.text.includes('打断了你蓄力中的'))).toBe(true);

    // 3) 敌方蓄力大招，玩家下回合打出足够伤害成功破招打断
    bundle.npcs['npc.charger'] = {
      id: 'npc.charger',
      name: '蓄力武师',
      description: '专注大招的对手。',
      combat: {
        hp: 150,
        energy: 50,
        attack: 5,
        defense: 0,
        dodge: 0,
        sparAllowed: true,
        moves: [
          {
            id: 'npc_big_charge',
            name: '崩山重锤',
            minLevel: 1,
            type: 'active',
            power: 2.0,
            chargeTurns: 1,
            interruptThreshold: 15,
            anim: 'heavy',
            text: '蓄力锤砸下！',
          },
        ],
      },
    };
    bundle.rooms['room.yard']!.npcs.push('npc.charger');

    const state3 = createNewGame(bundle, { playerId: 'p1', playerName: '剑修', seed: 15 });
    state3.players.p1!.room = 'room.yard';
    state3.players.p1!.stats['str'] = 18;
    const e3 = new Engine(bundle, state3);
    e3.dispatch({ type: 'equip', playerId: 'p1', item: 'item.sword' });
    e3.dispatch({ type: 'startCombat', playerId: 'p1', npc: 'npc.charger', mode: 'spar' });
    e3.dispatch({ type: 'combatTurn', playerId: 'p1', action: 'defend' });
    expect(getCombatView(e3, 'p1')?.enemyCharge?.moveName).toBe('崩山重锤');

    e3.dispatch({ type: 'combatTurn', playerId: 'p1', action: 'skill', moveId: 'move.sword_finisher' });
    const cv3 = getCombatView(e3, 'p1');
    expect(cv3?.enemyCharge).toBeNull();
    expect(cv3?.log.some((l) => l.text.includes('破招成功'))).toBe(true);
  });
});
