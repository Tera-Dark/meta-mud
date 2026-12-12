import type { WorldFiles } from '../../src/files';

/**
 * 与 `@mud/engine-core` 中 `miniWorld` 同构的最小合法世界包 YAML 夹具。
 */
export function validFiles(): WorldFiles {
  return {
    'world.yaml': `id: mini-world
name: 迷你江湖
version: 1.0.0
engineVersion: "1"
start:
  room: room.square
  stats:
    银两: 100
  items:
    - item: item.pill
      count: 2
stats:
  - id: 臂力
    name: 臂力
    kind: base
    default: 5
  - id: 根骨
    name: 根骨
    kind: base
    default: 4
  - id: 身法
    name: 身法
    kind: base
    default: 3
  - id: 攻击
    name: 攻击
    kind: derived
    formula: 臂力 * 2 + 身法
  - id: 气血
    name: 气血
    kind: resource
    max: 根骨 * 10 + 50
  - id: 银两
    name: 银两
    kind: base
    default: 0
equipmentSlots:
  - id: weapon
    name: 兵器
  - id: body
    name: 衣服
currencyStat: 银两
time:
  ticksPerHour: 60
  hourNames: [子, 丑, 寅, 卯, 辰, 巳, 午, 未, 申, 酉, 戌, 亥]
  startHour: 4
globalFlags:
  - town_alarm
`,
    'maps/town.yaml': `area:
  id: town
  name: 小镇
rooms:
  - id: room.square
    name: 广场
    description: 小镇中央的青石广场。
    exits:
      - dir: 北
        to: room.inn
      - dir: 东
        to: room.gate
        requires:
          hasItem: item.key
        blockedText: 城门紧锁。
      - dir: 下
        to: room.cellar
        visibleIf:
          flag: cellar_found
  - id: room.inn
    name: 客栈
    description: 热闹的小镇客栈。
    exits:
      - dir: 南
        to: room.square
    items:
      - item: item.sword
        count: 1
    npcs:
      - npc.waiter
  - id: room.gate
    name: 城门
    description: 小镇东面的城门。
    exits:
      - dir: 西
        to: room.square
  - id: room.cellar
    name: 地窖
    description: 广场下方隐秘的地窖。
    exits:
      - dir: 上
        to: room.square
`,
    'items/basic.yaml': `items:
  - id: item.sword
    name: 木剑
    description: 一柄普通的木剑。
    slot: weapon
    modifiers:
      - stat: 臂力
        add: 2
      - stat: 攻击
        mul: 0.1
  - id: item.key
    name: 铜钥匙
    description: 一把铜制钥匙。
  - id: item.pill
    name: 金创药
    description: 常见的疗伤药丸。
    stackable: true
    consumable: true
    use:
      - addStat:
          stat: 气血
          amount: 30
      - text: 你服下金创药，气血恢复了。
`,
    'npcs/town.yaml': `npcs:
  - id: npc.waiter
    name: 店小二
    description: 勤快麻利的客栈店小二。
`,
  };
}
