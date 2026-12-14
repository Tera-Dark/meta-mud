import type { WorldFiles } from '../src/index';
import { compileWorld } from '../src/index';

function createSkillWorldFiles(): WorldFiles {
  return {
    'world.yaml': `
id: m3-skill-world
name: 剑影试炼
version: 1.0.0
engineVersion: "1"
start:
  room: room.hall
  skills:
    - skill: skill.swift_sword
      level: 3
      equip: true
stats:
  - id: str
    name: 臂力
    kind: base
    default: 6
  - id: atk
    name: 攻击
    kind: derived
    formula: str * 2
  - id: hp
    name: 气血
    kind: resource
    max: "100"
  - id: mp
    name: 内力
    kind: resource
    max: "80"
equipmentSlots:
  - id: weapon
    name: 兵刃
combat:
  hpStat: hp
  energyStat: mp
  attackStat: atk
  weaponSlot: weapon
  defaultWeaponType: unarmed
skillSlots:
  - id: weapon
    name: 兵器武学
    kind: weapon
  - id: unarmed
    name: 拳脚
    kind: unarmed
time:
  ticksPerHour: 10
  hourNames: [子, 丑]
  startHour: 0
`,
    'skills/basic.yaml': `
skills:
  - id: skill.swift_sword
    name: 流云剑法
    slot: weapon
    weaponTypes: [sword]
    description: 轻灵连绵的剑法。
    maxLevel: 100
    modifiers:
      - stat: atk
        addPerTier: 3
        tierLevels: 10
    moves:
      - id: move.cloud_slash
        name: 云出岫
        type: attack
        power: 1.1
        anim: slash
        text: 剑走轻灵，斜劈而出！
      - id: move.cloud_pierce
        name: 飞云贯日
        type: active
        power: 1.6
        cost: 20
        cooldown: 2
        anim: thrust
        text: 剑尖聚气直刺破空！
`,
    'items/weapons.yaml': `
items:
  - id: item.blade_iron
    name: 铁剑
    description: 寻常铁剑。
    slot: weapon
    weaponType: sword
    modifiers:
      - stat: atk
        add: 5
  - id: item.manual
    name: 拳谱残页
    description: 记有流云剑法要诀。
    consumable: true
    use:
      - learnSkill:
          skill: skill.swift_sword
`,
    'npcs/sparring.yaml': `
npcs:
  - id: npc.guard
    name: 护院武师
    description: 精神矍铄的老武师。
    combat:
      hp: 80
      energy: 40
      attack: 10
      defense: 4
      dodge: 3
      weaponType: sword
      weaponName: 木剑
      skillName: 基础剑术
      sparAllowed: true
      moves:
        - id: guard_slash
          name: 横剑格挡
          power: 1.0
          anim: slash
          text: 护院武师斜劈试探！
`,
    'maps/hall.yaml': `
area:
  id: yard
  name: 演武场
rooms:
  - id: room.hall
    name: 练武厅
    description: 四壁陈列兵器架。
    exits: []
    npcs: [npc.guard]
    items:
      - item: item.blade_iron
        count: 1
`,
  };
}

describe('M3 武学、武器模板与回合制战斗 Schema 编译与校验', () => {
  test('合法的 skills/、weaponType、combat 与 npc.combat 应零警告编译通过', () => {
    const res = compileWorld(createSkillWorldFiles());
    expect(res.ok).toBe(true);
    expect(res.warnings).toEqual([]);
    if (!res.ok) return;

    expect(res.bundle.skills?.['skill.swift_sword']).toMatchObject({
      id: 'skill.swift_sword',
      name: '流云剑法',
      slot: 'weapon',
      weaponTypes: ['sword'],
    });
    expect(res.bundle.items['item.blade_iron']?.weaponType).toBe('sword');
    expect(res.bundle.npcs['npc.guard']?.combat?.weaponType).toBe('sword');
    expect(res.bundle.manifest.skillSlots).toHaveLength(2);
    expect(res.bundle.manifest.combat?.energyStat).toBe('mp');
  });

  test('引用不存在的武学槽位、起始武学或规则技能 ID 应返回明确错误', () => {
    const files = createSkillWorldFiles();
    files['world.yaml'] = files['world.yaml']!.replace(
      'skill: skill.swift_sword',
      'skill: skill.missing_start',
    );
    files['skills/basic.yaml'] = files['skills/basic.yaml']!.replace(
      'slot: weapon',
      'slot: unknown_slot',
    );
    files['items/weapons.yaml'] = files['items/weapons.yaml']!.replace(
      'skill: skill.swift_sword',
      'skill: skill.missing_rule',
    );

    const res = compileWorld(files);
    expect(res.ok).toBe(false);
    if (res.ok) return;

    const messages = res.errors.map((e) => e.message).join('\n');
    expect(messages).toContain('skill.missing_start');
    expect(messages).toContain('unknown_slot');
    expect(messages).toContain('skill.missing_rule');
  });
});
