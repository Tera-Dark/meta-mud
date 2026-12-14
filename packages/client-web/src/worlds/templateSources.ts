import type { WorldFiles } from '@mud/content-schema';

const rawAllWorldFiles = import.meta.glob<string>(
  '../../../../worlds/*/**/*.{yaml,yml}',
  {
    query: '?raw',
    import: 'default',
    eager: true,
  },
);

const FOLDER_FILE_RE = /(?:^|\/)worlds\/([^/]+)\/(.+)$/;

export function getBuiltinFolderFiles(folderName: string): WorldFiles {
  const files: WorldFiles = {};
  for (const [rawPath, content] of Object.entries(rawAllWorldFiles)) {
    const normalized = rawPath.replace(/\\/g, '/');
    const match = FOLDER_FILE_RE.exec(normalized);
    if (!match || match[1] !== folderName) {
      continue;
    }
    files[match[2]!] = content;
  }
  return files;
}

export function createMinimalWorldFiles(
  worldId: string,
  worldName: string,
): WorldFiles {
  return {
    'world.yaml': `id: ${worldId}
name: ${worldName}
version: 1.0.0
description: 全新自建元MUD文字世界，支持自由扩展场景、人物、数值与轮回规则。
engineVersion: "1"
mapReveal: all
theme:
  colors:
    paper: "#f3ecdc"
    paperDeep: "#e6d9bc"
    ink: "#2b2622"
    inkLight: "#6b6157"
    accent: "#a8322d"
    gold: "#9c7a3c"
    line: "rgba(43,38,34,.22)"
terms:
  hp: 气血
  character: 人物
  money: 银两
time:
  ticksPerHour: 12
  hourNames: [子, 丑, 寅, 卯, 辰, 巳, 午, 未, 申, 酉, 戌, 亥]
  startHour: 4
start:
  room: room.start
  items:
    - item: item.ration
      count: 2
  skills:
    - skill: skill.basic
      level: 1
      equip: true
stats:
  - id: 力量
    name: 力量
    kind: base
    default: 10
    min: 1
    group: primary
    groupLabel: 基础禀赋
    description: 影响攻击伤害。
    order: 1
  - id: 体质
    name: 体质
    kind: base
    default: 10
    min: 1
    group: primary
    groupLabel: 基础禀赋
    description: 影响气血上限与防御。
    order: 2
  - id: 气血
    name: 气血
    kind: resource
    max: "80 + 体质 * 4"
    default: 120
    min: 0
    group: vital
    groupLabel: 生存状态
    order: 10
  - id: 精力
    name: 精力
    kind: resource
    max: "100"
    default: 100
    min: 0
    group: vital
    groupLabel: 生存状态
    order: 11
  - id: 攻击
    name: 攻击
    kind: derived
    formula: "力量 * 1.5"
    group: combat
    groupLabel: 战斗能力
    order: 20
  - id: 防御
    name: 防御
    kind: derived
    formula: "体质 * 0.8"
    format: decimal
    group: combat
    groupLabel: 战斗能力
    order: 21
  - id: 银两
    name: 银两
    kind: base
    default: 100
    min: 0
    group: economy
    groupLabel: 随身财货
    order: 30
equipmentSlots:
  - id: weapon
    name: 兵器
combat:
  hpStat: 气血
  energyStat: 精力
  attackStat: 攻击
  defenseStat: 防御
  weaponSlot: weapon
  defaultWeaponType: unarmed
skillSlots:
  - id: unarmed
    name: 徒手技
    kind: unarmed
currencyStat: 银两
lifecycle:
  birth:
    realmName: 起始圣殿 · 轮回台
    realmIntro: 择定先天禀赋与出身，步入你创造的文字天地。
    guideName: 司命使
    confirmLabel: 踏入世界
    rerollLabel: 重掷禀赋
    defaultName: 无名旅人
    rollStats:
      - stat: 力量
        min: 7
        max: 15
      - stat: 体质
        min: 7
        max: 15
    origins:
      - id: origin.traveler
        name: 四海行者
        summary: 力量 +1、体质 +1
        description: 习惯孤身闯荡四方的行旅之人。
        statBonuses:
          力量: 1
          体质: 1
  afterlife:
    realmName: 往生渡口
    realmIntro: 魂归往生渡口，择一归途再续因果。
    guideName: 渡魂使
    reviveOptions:
      - id: revive_start
        label: 借魂还阳
        description: 返回初始之地继续行程。
        mode: revive
        room: room.start
        hpRatio: 0.7
        energyRatio: 0.6
      - id: reincarnate_start
        label: 转世重修
        description: 开启全新一世。
        mode: reincarnate
        keepSkills: true
`,
    'maps/core.yaml': `area:
  id: area.main
  name: 起始域
  description: 新世界初始区域。
rooms:
  - id: room.start
    name: 起始广场
    pos: { x: 0, y: 0 }
    description: 你创造的第一处场景，可以在「地图拓扑」中向八方或上下快速拓展新房间。
    exits: []
    items: []
    npcs: []
`,
    'items/core.yaml': `items:
  - id: item.ration
    name: 干粮药剂
    rarity: common
    description: 恢复 25 点气血的随身补给。
    stackable: true
    consumable: true
    value: 10
    castMs: 650
    use:
      - addStat:
          stat: 气血
          amount: 25
`,
    'skills/core.yaml': `skills:
  - id: skill.basic
    name: 基础体术
    slot: unarmed
    weaponTypes: [unarmed]
    description: 初始防身招式。
    maxLevel: 30
    moves:
      - id: move.basic_hit
        name: 直拳
        minLevel: 1
        type: attack
        power: 1
        anim: palm
        text: "{attacker}一记干脆利落的直拳击向{defender}！"
`,
    'npcs/core.yaml': `npcs: []
`,
    'dialogues/core.yaml': `dialogues: []
`,
    'quests/core.yaml': `quests: []
`,
    'clues/core.yaml': `clues: []
`,
    'events/core.yaml': `events: []
`,
  };
}
