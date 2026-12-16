import {
  Engine,
  type WorldBundle,
  createNewGame,
  getCombatView,
  getInventoryCapacity,
  getPlayerView,
  getSkillView,
  loadSave,
  serializeSave,
} from '../src';

function createM11Bundle(): WorldBundle {
  return {
    manifest: {
      id: 'm11-test',
      name: 'M11 测试界',
      version: '1.0.0',
      engineVersion: '1',
      currencyStat: '银两',
      inventory: {
        baseSlots: 2,
        maxSlots: 4,
        slotLabel: '格',
      },
      start: {
        room: 'room.hall',
        stats: { 气血: 120, 内力: 100, 臂力: 14, 根骨: 10, 身法: 10, 潜能: 30, 银两: 200 },
        items: [{ item: 'item.pill', count: 2 }],
        skills: [{ skill: 'skill.sword', level: 1, equip: true }],
      },
      stats: [
        { id: '臂力', name: '臂力', kind: 'base', default: 10 },
        { id: '根骨', name: '根骨', kind: 'base', default: 10 },
        { id: '身法', name: '身法', kind: 'base', default: 10 },
        { id: '气血', name: '气血', kind: 'resource', max: '根骨 * 10 + 20' },
        { id: '内力', name: '内力', kind: 'resource', max: '100' },
        { id: '攻击', name: '攻击', kind: 'derived', formula: '臂力 * 2' },
        { id: '防御', name: '防御', kind: 'derived', formula: '根骨' },
        { id: '闪避', name: '闪避', kind: 'derived', formula: '身法' },
        { id: '暴击', name: '暴击', kind: 'derived', formula: '10' },
        { id: '潜能', name: '潜能', kind: 'base', default: 0, min: 0 },
        { id: '银两', name: '银两', kind: 'base', default: 0, min: 0 },
      ],
      equipmentSlots: [{ id: 'weapon', name: '兵器' }],
      combat: {
        hpStat: '气血',
        energyStat: '内力',
        attackStat: '攻击',
        defenseStat: '防御',
        dodgeStat: '闪避',
        critStat: '暴击',
        weaponSlot: 'weapon',
        defaultWeaponType: 'unarmed',
      },
      skillSlots: [{ id: 'weapon', name: '兵器武学', kind: 'weapon' }],
      progression: {
        realms: [
          { id: 'realm.1', name: '初入门墙', description: '初始' },
          {
            id: 'realm.2',
            name: '登堂入室',
            description: '二阶',
            onBreakthrough: [{ type: 'expandInventory', amount: 1 }],
          },
        ],
      },
      skillSystem: {
        practiceXp: 10,
        comprehendStat: '潜能',
        comprehendCost: 10,
        comprehendXp: 50,
        comprehendLabel: '潜能参悟',
        realmLevelCaps: {
          'realm.1': 3,
          'realm.2': 10,
        },
        tiers: [
          { minLevel: 1, name: '初学乍练', color: '#6b6157', powerBonus: 0 },
          { minLevel: 3, name: '初窥门径', color: '#2f6f4e', powerBonus: 0.15 },
          { minLevel: 5, name: '融会贯通', color: '#2b5c8f', powerBonus: 0.3 },
        ],
      },
      time: { ticksPerHour: 6, hourNames: ['子'], startHour: 0 },
      globalFlags: [],
      idRenames: {},
      plugins: [],
    },
    areas: { 'area.1': { id: 'area.1', name: '演武界' } },
    rooms: {
      'room.hall': {
        id: 'room.hall',
        area: 'area.1',
        name: '练武堂',
        description: '青石地板。',
        exits: [],
        items: [
          { item: 'item.sword', count: 1 },
          { item: 'item.sabre', count: 1 },
          { item: 'item.pill', count: 2 },
        ],
        npcs: ['npc.merchant', 'npc.boss'],
      },
    },
    items: {
      'item.pill': {
        id: 'item.pill',
        name: '金创药',
        description: '回血',
        stackable: true,
        maxStack: 99,
        consumable: true,
        category: 'consumable',
        modifiers: [],
        value: 10,
        tags: [],
        use: [{ type: 'addStat', stat: '气血', amount: 25 }],
      },
      'item.sword': {
        id: 'item.sword',
        name: '铁剑',
        description: '长剑',
        stackable: false,
        maxStack: 1,
        slot: 'weapon',
        weaponType: 'sword',
        consumable: false,
        modifiers: [{ stat: '攻击', add: 4 }],
        value: 20,
        tags: [],
      },
      'item.sabre': {
        id: 'item.sabre',
        name: '单刀',
        description: '单刀',
        stackable: false,
        maxStack: 1,
        slot: 'weapon',
        weaponType: 'blade',
        consumable: false,
        modifiers: [],
        value: 20,
        tags: [],
      },
      'item.pouch': {
        id: 'item.pouch',
        name: '行军百宝囊',
        description: '扩容 2 格',
        stackable: true,
        maxStack: 99,
        consumable: true,
        category: 'misc',
        modifiers: [],
        value: 40,
        tags: ['扩容'],
        use: [{ type: 'expandInventory', amount: 2 }],
      },
    },
    npcs: {
      'npc.merchant': {
        id: 'npc.merchant',
        name: '货郎',
        description: '卖东西',
        shop: {
          items: [
            { item: 'item.pouch', price: 40 },
            { item: 'item.sabre', price: 20 },
          ],
        },
      },
      'npc.boss': {
        id: 'npc.boss',
        name: '铁掌教头',
        description: '护院教头',
        combat: {
          hp: 140,
          energy: 60,
          attack: 8,
          defense: 0,
          dodge: 0,
          weaponType: 'unarmed',
          weaponName: '空手',
          sparAllowed: true,
          moves: [
            {
              id: 'boss_charge',
              name: '惊雷重掌',
              minLevel: 1,
              type: 'active',
              power: 2.0,
              chargeTurns: 1,
              interruptThreshold: 30,
              anim: 'heavy',
              text: '蓄势拍出！',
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
        description: '灵动剑招',
        maxLevel: 10,
        moves: [
          {
            id: 'move.slash',
            name: '斜削',
            minLevel: 1,
            type: 'attack',
            power: 1,
            anim: 'slash',
            text: '{attacker}挥剑斜削！',
          },
          {
            id: 'move.break',
            name: '松风穿心',
            minLevel: 1,
            type: 'active',
            power: 1.4,
            hitBonus: 1,
            cost: 15,
            cooldown: 2,
            interruptBonus: 2,
            anim: 'thrust',
            text: '{attacker}递出一记凌厉破招剑锋！',
          },
          {
            id: 'move.big_charge',
            name: '长虹经天',
            minLevel: 1,
            type: 'active',
            power: 2.2,
            cost: 20,
            cooldown: 3,
            chargeTurns: 1,
            interruptThreshold: 50,
            anim: 'heavy',
            text: '{attacker}长虹一剑！',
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

describe('M11 行囊分类软硬上限、技能阶级参悟与破招打断', () => {
  test('行囊软上限拦截 take/buy，堆叠物免占新格，扩容严格受硬上限钳制且存档向后兼容', () => {
    const bundle = createM11Bundle();
    const state = createNewGame(bundle, { playerId: 'p1', playerName: '少侠', seed: 1 });
    const engine = new Engine(bundle, state);

    // 初始：2 个金创药（stackable 占 1 格），上限 2 格
    expect(getInventoryCapacity(bundle, state.players.p1!)).toMatchObject({
      used: 1,
      capacity: 2,
      maxCapacity: 4,
      remaining: 1,
      isFull: false,
    });

    // 拾取可堆叠的同种物品（金创药）不新增占用格，仍占 1 格
    expect(engine.dispatch({ type: 'take', playerId: 'p1', item: 'item.pill', count: 2 }).ok).toBe(true);
    // 拾取 1 把铁剑，占用达到 2/2（已满）
    expect(engine.dispatch({ type: 'take', playerId: 'p1', item: 'item.sword' }).ok).toBe(true);
    expect(getInventoryCapacity(bundle, state.players.p1!)?.isFull).toBe(true);

    // 此时试图拾取或购买占新格的单刀，应被拦截且不扣银两
    const moneyBefore = state.players.p1!.stats['银两'];
    const failTake = engine.dispatch({ type: 'take', playerId: 'p1', item: 'item.sabre' });
    expect(failTake.ok).toBe(false);
    const failBuy = engine.dispatch({ type: 'buy', playerId: 'p1', npc: 'npc.merchant', item: 'item.sabre' });
    expect(failBuy.ok).toBe(false);
    expect(state.players.p1!.stats['银两']).toBe(moneyBefore);

    // 消耗品扩容并受硬上限 4 格钳制（通过突破 +1 与百宝囊 +2，最多到 4）
    expect(engine.dispatch({ type: 'breakthrough', playerId: 'p1' }).ok).toBe(true);
    expect(getInventoryCapacity(bundle, state.players.p1!)?.capacity).toBe(3);

    expect(engine.dispatch({ type: 'buy', playerId: 'p1', npc: 'npc.merchant', item: 'item.pouch' }).ok).toBe(true);
    expect(getPlayerView(engine, 'p1').inventoryCapacity?.used).toBe(3);
    expect(engine.dispatch({ type: 'use', playerId: 'p1', item: 'item.pouch' }).ok).toBe(true);
    const capAfterPouch = getInventoryCapacity(bundle, state.players.p1!);
    expect(capAfterPouch?.capacity).toBe(4);
    expect(capAfterPouch?.canExpand).toBe(false);

    // 验证旧存档无 inventoryBonusSlots 字段时可无警告加载并补 0
    const rawSave = JSON.parse(serializeSave(state, { savedAt: 1000 }));
    delete rawSave.state.players.p1.inventoryBonusSlots;
    const loaded = loadSave(JSON.stringify(rawSave), bundle);
    expect(loaded.warnings).toEqual([]);
    expect(loaded.state.players.p1?.inventoryBonusSlots).toBe(0);
  });

  test('技能评价阶级随重数晋升，潜能参悟无每日限制，受境界等级上限约束且突破后解封', () => {
    const bundle = createM11Bundle();
    const state = createNewGame(bundle, { playerId: 'p1', playerName: '剑修', seed: 2 });
    const engine = new Engine(bundle, state);

    let sView = getSkillView(engine, 'p1');
    expect(sView.learned[0]?.tierName).toBe('初学乍练');
    expect(sView.learned[0]?.effectiveMaxLevel).toBe(3);
    expect(sView.learned[0]?.cappedByRealm).toBe(true);

    // 连续消耗潜能参悟，无任何每日限制
    expect(engine.dispatch({ type: 'comprehendSkill', playerId: 'p1', skill: 'skill.sword' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'comprehendSkill', playerId: 'p1', skill: 'skill.sword' }).ok).toBe(true);
    expect(state.players.p1!.stats['潜能']).toBe(10);

    sView = getSkillView(engine, 'p1');
    expect(sView.learned[0]?.level).toBe(3);
    expect(sView.learned[0]?.tierName).toBe('初窥门径');

    // 卡在 realm.1 的 3 重上限时不可再参悟或演练
    const capped = engine.dispatch({ type: 'comprehendSkill', playerId: 'p1', skill: 'skill.sword' });
    expect(capped.ok).toBe(false);

    // 突破境界到 realm.2 后解封至 10 重，可继续参悟升级到 4 重以上（3->4 需要 60 xp，先参悟 +50 再演练 +10）
    expect(engine.dispatch({ type: 'breakthrough', playerId: 'p1' }).ok).toBe(true);
    expect(getSkillView(engine, 'p1').learned[0]?.effectiveMaxLevel).toBe(10);
    expect(engine.dispatch({ type: 'comprehendSkill', playerId: 'p1', skill: 'skill.sword' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'practiceSkill', playerId: 'p1', skill: 'skill.sword' }).ok).toBe(true);
    expect(getSkillView(engine, 'p1').learned[0]?.level).toBeGreaterThanOrEqual(4);
  });

  test('interruptBonus 破招倍率击破敌方蓄力并致使其失衡无法反击，防御可主动散去蓄力', () => {
    const bundle = createM11Bundle();
    const state = createNewGame(bundle, { playerId: 'p1', playerName: '少侠', seed: 9 });
    const engine = new Engine(bundle, state);

    engine.dispatch({ type: 'take', playerId: 'p1', item: 'item.sword' });
    engine.dispatch({ type: 'equip', playerId: 'p1', item: 'item.sword' });
    engine.dispatch({ type: 'startCombat', playerId: 'p1', npc: 'npc.boss', mode: 'spar' });

    // 先验证开启蓄力后，防御可直接散去自身蓄力
    expect(
      engine.dispatch({ type: 'combatTurn', playerId: 'p1', action: 'skill', moveId: 'move.big_charge' }).ok,
    ).toBe(true);
    expect(getCombatView(engine, 'p1')?.playerCharge).not.toBeNull();
    // 敌方此时也蓄力了惊雷重掌（阈值 30）
    expect(getCombatView(engine, 'p1')?.enemyCharge?.moveName).toBe('惊雷重掌');

    expect(engine.dispatch({ type: 'combatTurn', playerId: 'p1', action: 'defend' }).ok).toBe(true);
    expect(getCombatView(engine, 'p1')?.playerCharge).toBeNull();

    // 重新触发一次让 boss 开始蓄力（此时 boss 刚放完，下回合又会抽到唯一的 boss_charge）
    engine.dispatch({ type: 'combatTurn', playerId: 'p1', action: 'attack' });
    expect(getCombatView(engine, 'p1')?.enemyCharge?.moveName).toBe('惊雷重掌');

    // 使用带 interruptBonus: 2 的「松风穿心」（基础伤害约 32*1.4≈45，即便降一档乘以 2 倍破招效率必破 30 阈值）
    expect(
      engine.dispatch({ type: 'combatTurn', playerId: 'p1', action: 'skill', moveId: 'move.break' }).ok,
    ).toBe(true);
    const cv = getCombatView(engine, 'p1')!;
    expect(cv.enemyCharge).toBeNull();
    // 敌方失衡，因此本回合 lastExchange 中应无 enemy 步骤且 player 步骤标记 interrupted & staggered
    expect(cv.lastExchange).toHaveLength(1);
    expect(cv.lastExchange[0]).toMatchObject({
      side: 'player',
      interrupted: true,
      staggered: true,
    });
  });
});
