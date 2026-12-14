import {
  Engine,
  createNewGame,
  parseTextCommand,
  type WorldBundle,
} from '../src';

function createParseFixture(): WorldBundle {
  return {
    manifest: {
      id: 'parse-test',
      name: '指令解析测试',
      version: '1.0.0',
      engineVersion: '1',
      start: {
        room: 'room.hall',
        items: [
          { item: 'item.tea', count: 2 },
          { item: 'item.sword', count: 1 },
        ],
        skills: [{ skill: 'skill.sword', level: 1, equip: true }],
      },
      stats: [
        { id: 'hp', name: '体力', kind: 'resource', max: '100' },
        { id: 'atk', name: '攻击', kind: 'base', default: 10 },
        { id: 'gold', name: '铜钱', kind: 'base', default: 50 },
      ],
      equipmentSlots: [{ id: 'weapon', name: '兵器' }],
      currencyStat: 'gold',
      combat: {
        hpStat: 'hp',
        attackStat: 'atk',
        weaponSlot: 'weapon',
      },
      skillSlots: [{ id: 'weapon', name: '兵器招式', kind: 'weapon' }],
      time: { ticksPerHour: 10, hourNames: ['子'], startHour: 0 },
      globalFlags: [],
      idRenames: {},
      plugins: [],
    },
    areas: { town: { id: 'town', name: '城镇' } },
    rooms: {
      'room.hall': {
        id: 'room.hall',
        name: '大厅',
        area: 'town',
        description: '宽敞的大厅。',
        exits: [],
        items: [],
        npcs: ['npc.vendor'],
      },
    },
    items: {
      'item.tea': {
        id: 'item.tea',
        name: '清茶',
        description: '清香热茶。',
        stackable: true,
        maxStack: 99,
        consumable: false,
        value: 8,
        tags: [],
        modifiers: [],
      },
      'item.sword': {
        id: 'item.sword',
        name: '木剑',
        description: '练功木剑。',
        slot: 'weapon',
        weaponType: 'sword',
        stackable: false,
        maxStack: 1,
        consumable: false,
        value: 20,
        tags: [],
        modifiers: [],
      },
    },
    skills: {
      'skill.sword': {
        id: 'skill.sword',
        name: '松风剑法',
        slot: 'weapon',
        weaponTypes: ['sword'],
        description: '剑法。',
        maxLevel: 50,
        moves: [
          {
            id: 'move.sun',
            name: '松风贯日',
            minLevel: 1,
            type: 'active',
            power: 1.5,
            anim: 'thrust',
            text: '一剑刺出！',
          },
        ],
      },
    },
    npcs: {
      'npc.vendor': {
        id: 'npc.vendor',
        name: '店小二',
        description: '掌柜伙计。',
        shop: {
          items: [{ item: 'item.tea', price: 8 }],
        },
        combat: {
          hp: 50,
          attack: 5,
          sparAllowed: true,
          moves: [
            {
              id: 'm1',
              name: '推掌',
              minLevel: 1,
              type: 'attack',
              power: 1,
              anim: 'palm',
              text: '推掌试探。',
            },
          ],
        },
      },
    },
    dialogues: {},
    quests: {},
    clues: {},
    events: {},
  };
}

describe('parseTextCommand 扩展文本指令解析', () => {
  test('支持交易、赠礼、技能与战斗指令解析并保持向后兼容', () => {
    const bundle = createParseFixture();
    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '侠客',
      seed: 1,
    });
    const engine = new Engine(bundle, state);
    const ctx = { bundle, state: engine.state, playerId: 'p1' };

    expect(parseTextCommand('买 清茶', ctx)).toEqual({
      ok: true,
      command: { type: 'buy', playerId: 'p1', npc: 'npc.vendor', item: 'item.tea' },
    });
    expect(parseTextCommand('sell 店小二 清茶', ctx)).toEqual({
      ok: true,
      command: { type: 'sell', playerId: 'p1', npc: 'npc.vendor', item: 'item.tea' },
    });
    expect(parseTextCommand('赠 店小二 清茶', ctx)).toEqual({
      ok: true,
      command: { type: 'gift', playerId: 'p1', npc: 'npc.vendor', item: 'item.tea' },
    });

    expect(parseTextCommand('演练 松风剑法', ctx)).toEqual({
      ok: true,
      command: { type: 'practiceSkill', playerId: 'p1', skill: 'skill.sword' },
    });
    expect(parseTextCommand('激发 松风剑法', ctx)).toEqual({
      ok: true,
      command: { type: 'equipSkill', playerId: 'p1', skill: 'skill.sword' },
    });
    expect(parseTextCommand('卸技 兵器招式', ctx)).toEqual({
      ok: true,
      command: { type: 'unequipSkill', playerId: 'p1', slot: 'weapon' },
    });

    expect(parseTextCommand('切磋 店小二', ctx)).toEqual({
      ok: true,
      command: { type: 'startCombat', playerId: 'p1', npc: 'npc.vendor', mode: 'spar' },
    });
    expect(parseTextCommand('战 店小二', ctx)).toEqual({
      ok: true,
      command: { type: 'startCombat', playerId: 'p1', npc: 'npc.vendor', mode: 'real' },
    });
    expect(parseTextCommand('出招', ctx)).toEqual({
      ok: true,
      command: { type: 'combatTurn', playerId: 'p1', action: 'attack' },
    });
    expect(parseTextCommand('防御', ctx)).toEqual({
      ok: true,
      command: { type: 'combatTurn', playerId: 'p1', action: 'defend' },
    });
    expect(parseTextCommand('撤退', ctx)).toEqual({
      ok: true,
      command: { type: 'combatTurn', playerId: 'p1', action: 'flee' },
    });
    expect(parseTextCommand('绝招 松风贯日', ctx)).toEqual({
      ok: true,
      command: {
        type: 'combatTurn',
        playerId: 'p1',
        action: 'skill',
        moveId: 'move.sun',
      },
    });
    expect(parseTextCommand('收剑', ctx)).toEqual({
      ok: true,
      command: { type: 'closeCombat', playerId: 'p1' },
    });
  });
});
