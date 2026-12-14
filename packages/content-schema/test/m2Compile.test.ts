import type { WorldFiles } from '../src/index';
import { compileWorld } from '../src/index';

function baseFiles(): WorldFiles {
  return {
    'world.yaml': `
id: m2-test-world
name: 叙事测试世界
version: 1.0.0
engineVersion: "1"
start:
  room: room.start
  stats:
    hp: 100
    gold: 10
stats:
  - id: hp
    name: 气血
    kind: base
    default: 100
  - id: gold
    name: 纹银
    kind: base
    default: 0
equipmentSlots: []
currencyStat: gold
time:
  ticksPerHour: 10
  hourNames: [子, 丑, 寅, 卯, 辰, 巳]
  startHour: 1
`,
    'maps/main.yaml': `
area:
  id: town
  name: 古镇
rooms:
  - id: room.start
    name: 长街
    description: 一条青石长街。
    descriptions:
      - when:
          flag: solved
        text: 石碑暗格已经打开的青石长街。
    exits: []
    items: []
    npcs: [npc.sage]
    searchEffects:
      - addClue: clue.note
    props:
      - id: prop.stele
        name: 古碑
        description: 一块刻满篆文的古碑。
        initialState:
          taps: 0
        actions:
          - id: read
            label: 细看碑文
            effects:
              - incPropState:
                  prop: prop.stele
                  key: taps
                  delta: 1
              - randomBranch:
                  - weight: 2
                    effects:
                      - addClue: clue.note
                  - weight: 1
                    effects:
                      - waitHours: 1
        useItem:
          - item: item.brush
            consume: false
            effects:
              - setPropState:
                  prop: prop.stele
                  key: brushed
                  value: true
        puzzle:
          kind: code
          answers: [松风]
          solvedFlag: solved
          solvedEffects:
            - completeQuest: quest.main
`,
    'items/basic.yaml': `
items:
  - id: item.brush
    name: 旧毛笔
    description: 沾着残墨的毛笔。
`,
    'npcs/town.yaml': `
npcs:
  - id: npc.sage
    name: 老先生
    description: 守着古碑的老先生。
    dialogue: dlg.sage
    schedule:
      - hours: [1, 2]
        room: room.start
    useItem:
      - item: item.brush
        consume: true
        effects:
          - advanceQuest: quest.main
`,
    'clues/town.yaml': `
clues:
  - id: clue.note
    title: 残纸记录
    content: 上面写着两字“松风”。
    category: 密语
`,
    'dialogues/town.yaml': `
dialogues:
  - id: dlg.sage
    start: root
    nodes:
      - id: root
        text: 这块碑似乎与往事有关。
        choices:
          - id: ask
            text: 请教碑文来历
            effects:
              - startQuest: quest.main
            next: detail
          - id: bye
            text: 告辞
      - id: detail
        speaker: 老先生
        text: 答案或许藏在风声里。
        choices: []
`,
    'quests/town.yaml': `
quests:
  - id: quest.main
    title: 古碑之谜
    description: 查明古碑背后的来历。
    stages:
      - id: find_clue
        title: 寻觅线索
        description: 寻找关于古碑的线索。
        objectives:
          - id: get_note
            text: 获取残纸线索
            doneIf:
              hasClue: clue.note
        next: solve_stele
      - id: solve_stele
        title: 破译碑文
        description: 解开古碑密语。
        objectives:
          - id: unlock
            text: 对照状态破译
            doneIf:
              propState:
                prop: prop.stele
                key: brushed
`,
    'events/town.yaml': `
events:
  - id: evt.enter_start
    trigger:
      type: enterRoom
      room: room.start
    once: true
    cond:
      questStatus:
        quest: quest.main
        status: active
        stage: find_clue
    effects:
      - text: 你回到长街，风声在古碑间回响。
`,
  };
}

describe('M2 内容校验与编译', () => {
  test('完整编译对话、事件、任务、线索、物件解谜与 NPC 日程，无告警', () => {
    const res = compileWorld(baseFiles());
    expect(res.warnings).toEqual([]);
    expect(res.ok).toBe(true);
    if (!res.ok) {
      throw new Error(JSON.stringify(res.errors));
    }
    const { bundle } = res;
    expect(bundle.clues?.['clue.note']?.category).toBe('密语');
    expect(bundle.quests?.['quest.main']?.stages).toHaveLength(2);
    expect(bundle.dialogues?.['dlg.sage']?.nodes.root?.choices).toHaveLength(2);
    expect(bundle.events?.['evt.enter_start']?.once).toBe(true);
    expect(bundle.rooms['room.start']?.props?.[0]?.puzzle?.kind).toBe('code');
    expect(bundle.npcs['npc.sage']?.dialogue).toBe('dlg.sage');
  });

  test('检测无效的 M2 跨引用与断链（clue/quest/dialogue/prop/next/trigger/schedule）', () => {
    const files = baseFiles();
    files['npcs/town.yaml'] = `
npcs:
  - id: npc.sage
    name: 老先生
    description: 说明。
    dialogue: dlg.missing
    schedule:
      - hours: [99]
        room: room.missing
`;
    files['dialogues/town.yaml'] = `
dialogues:
  - id: dlg.sage
    start: missing_start
    nodes:
      - id: root
        text: 文本
        choices:
          - id: c1
            text: 选项
            next: missing_next
            effects:
              - addClue: clue.missing
              - startQuest: quest.missing
              - startDialogue: dlg.missing
`;
    files['quests/town.yaml'] = `
quests:
  - id: quest.main
    title: 任务
    description: 描述
    stages:
      - id: s1
        title: 阶段一
        description: 阶段
        next: s_missing
`;
    files['events/town.yaml'] = `
events:
  - id: evt.bad
    trigger:
      type: timeHour
      hours: [12]
    cond:
      propState:
        prop: prop.missing
        key: ok
    effects: []
`;

    const res = compileWorld(files);
    expect(res.ok).toBe(false);
    if (res.ok) return;
    const msgs = res.errors.map((e) => e.message).join('\n');
    expect(msgs).toContain('对话「dlg.missing」不存在');
    expect(msgs).toContain('房间「room.missing」不存在');
    expect(msgs).toContain('起始节点「missing_start」不存在');
    expect(msgs).toContain('选项指向的节点「missing_next」不存在');
    expect(msgs).toContain('线索「clue.missing」不存在');
    expect(msgs).toContain('任务「quest.missing」不存在');
    expect(msgs).toContain('不存在的阶段「s_missing」');
    expect(msgs).toContain('物件「prop.missing」不存在');
    expect(msgs).toContain('超出 hourNames 范围');
  });

  test('检测重复 prop id 与 randomBranch 内部的非法引用', () => {
    const files = baseFiles();
    files['maps/main.yaml'] = `
area:
  id: town
  name: 古镇
rooms:
  - id: room.start
    name: 长街
    description: 长街。
    exits: []
    items: []
    npcs: []
    props:
      - id: prop.dup
        name: A
        description: A
        actions:
          - id: a
            label: 试
            effects:
              - randomBranch:
                  - effects:
                      - giveItem: item.nope
      - id: prop.dup
        name: B
        description: B
`;

    const res = compileWorld(files);
    expect(res.ok).toBe(false);
    if (res.ok) return;
    const msgs = res.errors.map((e) => e.message).join('\n');
    expect(msgs).toContain('重复的 ID「prop.dup」');
    expect(msgs).toContain('物品「item.nope」不存在');
  });

  test('支持世界清单 onboarding 配置的规范化与跨引用/重复步骤检查', () => {
    const validFiles = baseFiles();
    validFiles['world.yaml'] += `
onboarding:
  introText: 欢迎来到叙事世界。
  steps:
    - id: s1
      title: 寻觅线索
      hint: 尝试搜寻周边。
      highlight: search
      doneIf:
        hasClue: clue.note
  completionText: 指引已完成！
`;
    const okRes = compileWorld(validFiles);
    expect(okRes.ok).toBe(true);
    if (okRes.ok) {
      expect(okRes.bundle.manifest.onboarding?.steps[0]?.doneIf).toEqual({
        type: 'hasClue',
        clue: 'clue.note',
      });
    }

    const badFiles = baseFiles();
    badFiles['world.yaml'] += `
onboarding:
  steps:
    - id: dup_step
      title: 步骤一
      hint: 提示
      doneIf:
        hasClue: clue.not_exist
    - id: dup_step
      title: 步骤二
      hint: 提示
`;
    const badRes = compileWorld(badFiles);
    expect(badRes.ok).toBe(false);
    if (!badRes.ok) {
      const msgs = badRes.errors.map((e) => e.message).join('\n');
      expect(msgs).toContain('新手引导步骤 ID「dup_step」重复');
      expect(msgs).toContain('线索「clue.not_exist」不存在');
    }
  });

  test('校验 NPC 商店、赠礼物品与 npcAffinity/addAffinity 跨引用', () => {
    const okFiles = baseFiles();
    okFiles['npcs/town.yaml'] = `
npcs:
  - id: npc.sage
    name: 老先生
    description: 守碑人。
    title: 青石老人
    role: 隐士
    greetings:
      - when:
          npcAffinity:
            npc: npc.sage
            gte: 10
        text: 老友来了！
      - text: 请看古碑。
    shop:
      sellRate: 0.5
      items:
        - item: item.brush
          price: 15
    gifts:
      - item: item.brush
        delta: 12
        effects:
          - addAffinity:
              npc: npc.sage
              amount: 5
`;
    expect(compileWorld(okFiles).ok).toBe(true);

    const badFiles = baseFiles();
    badFiles['npcs/town.yaml'] = `
npcs:
  - id: npc.sage
    name: 老先生
    description: 守碑人。
    shop:
      items:
        - item: item.missing_shop
          price: 10
    gifts:
      - item: item.missing_gift
        delta: 5
    actions:
      - id: act
        label: 试试
        requires:
          npcAffinity:
            npc: npc.missing_ref
            gte: 1
        effects:
          - addAffinity:
              npc: npc.missing_eff
              amount: 2
`;
    const badRes = compileWorld(badFiles);
    expect(badRes.ok).toBe(false);
    if (!badRes.ok) {
      const msgs = badRes.errors.map((e) => e.message).join('\n');
      expect(msgs).toContain('物品「item.missing_shop」不存在');
      expect(msgs).toContain('物品「item.missing_gift」不存在');
      expect(msgs).toContain('NPC「npc.missing_ref」不存在');
      expect(msgs).toContain('NPC「npc.missing_eff」不存在');
    }
  });
});
