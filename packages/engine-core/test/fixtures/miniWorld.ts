import type { WorldBundle } from '../../src/content/types';

export function miniWorld(): WorldBundle {
  return {
    manifest: {
      id: 'mini-world',
      name: '迷你江湖',
      version: '1.0.0',
      engineVersion: '1',
      start: {
        room: 'room.square',
        stats: { 银两: 100 },
        items: [{ item: 'item.pill', count: 2 }],
      },
      stats: [
        { id: '臂力', name: '臂力', kind: 'base', default: 5 },
        { id: '根骨', name: '根骨', kind: 'base', default: 4 },
        { id: '身法', name: '身法', kind: 'base', default: 3 },
        { id: '攻击', name: '攻击', kind: 'derived', formula: '臂力 * 2 + 身法' },
        { id: '气血', name: '气血', kind: 'resource', max: '根骨 * 10 + 50' },
        { id: '银两', name: '银两', kind: 'base', default: 0 },
      ],
      equipmentSlots: [
        { id: 'weapon', name: '兵器' },
        { id: 'body', name: '衣服' },
      ],
      currencyStat: '银两',
      time: {
        ticksPerHour: 60,
        hourNames: ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'],
        startHour: 4,
      },
      globalFlags: ['town_alarm'],
      idRenames: {},
      plugins: [],
    },
    areas: {
      town: {
        id: 'town',
        name: '小镇',
      },
    },
    rooms: {
      'room.square': {
        id: 'room.square',
        area: 'town',
        name: '广场',
        description: '小镇中央的青石广场。',
        exits: [
          { dir: '北', to: 'room.inn' },
          {
            dir: '东',
            to: 'room.gate',
            requires: { type: 'hasItem', item: 'item.key', count: 1 },
            blockedText: '城门紧锁。',
          },
          {
            dir: '下',
            to: 'room.cellar',
            visibleIf: { type: 'flag', flag: 'cellar_found' },
          },
        ],
        items: [],
        npcs: [],
      },
      'room.inn': {
        id: 'room.inn',
        area: 'town',
        name: '客栈',
        description: '热闹的小镇客栈。',
        exits: [{ dir: '南', to: 'room.square' }],
        items: [{ item: 'item.sword', count: 1 }],
        npcs: ['npc.waiter'],
      },
      'room.gate': {
        id: 'room.gate',
        area: 'town',
        name: '城门',
        description: '小镇东面的城门。',
        exits: [{ dir: '西', to: 'room.square' }],
        items: [],
        npcs: [],
      },
      'room.cellar': {
        id: 'room.cellar',
        area: 'town',
        name: '地窖',
        description: '广场下方隐秘的地窖。',
        exits: [{ dir: '上', to: 'room.square' }],
        items: [],
        npcs: [],
      },
    },
    items: {
      'item.sword': {
        id: 'item.sword',
        name: '木剑',
        description: '一柄普通的木剑。',
        stackable: false,
        maxStack: 1,
        slot: 'weapon',
        modifiers: [
          { stat: '臂力', add: 2 },
          { stat: '攻击', mul: 0.1 },
        ],
        consumable: false,
        value: 0,
        tags: [],
      },
      'item.key': {
        id: 'item.key',
        name: '铜钥匙',
        description: '一把铜制钥匙。',
        stackable: false,
        maxStack: 1,
        modifiers: [],
        consumable: false,
        value: 0,
        tags: [],
      },
      'item.pill': {
        id: 'item.pill',
        name: '金创药',
        description: '常见的疗伤药丸。',
        stackable: true,
        maxStack: 99,
        modifiers: [],
        use: [
          { type: 'addStat', stat: '气血', amount: 30 },
          { type: 'text', text: '你服下金创药，气血恢复了。' },
        ],
        consumable: true,
        value: 0,
        tags: [],
      },
    },
    npcs: {
      'npc.waiter': {
        id: 'npc.waiter',
        name: '店小二',
        description: '勤快麻利的客栈店小二。',
      },
    },
  };
}
