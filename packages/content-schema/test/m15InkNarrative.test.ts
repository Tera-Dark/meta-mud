import { compileWorld } from '../src';
import { Engine, createNewGame, getDialogueView } from '@mud/engine-core';

function createBaseInkWorldFiles(inkContent: string): Record<string, string> {
  return {
    'world.yaml': `
id: ink-test
name: 墨韵世界
version: 1.0.0
engineVersion: "1"
start:
  room: room.tea
  stats:
    银两: 20
stats:
  - id: 银两
    name: 银两
    kind: resource
    max: "999"
    default: 20
    min: 0
  - id: 声望
    name: 声望
    kind: base
    default: 10
time:
  ticksPerHour: 60
  hourNames: [子, 卯, 午, 酉]
  startHour: 0
`,
    'maps/tea.yaml': `
area:
  id: area.town
  name: 青石坊
rooms:
  - id: room.tea
    name: 茶楼
    description: 一座临街老茶楼
    npcs:
      - npc.teller
    exits: []
`,
    'items/book.yaml': `
items:
  - id: item.tea_token
    name: 茶牌
    description: 铜制茶牌
    stackable: true
    maxStack: 10
`,
    'quests/q.yaml': `
quests:
  - id: quest.ink_legend
    title: 茶楼奇闻
    description: 查明古碑来历
    stages:
      - id: s1
        title: 询问茶客
        description: 向茶楼说书人打听消息
`,
    'clues/c.yaml': `
clues:
  - id: clue.stele
    title: 断碑残片
    content: 碑文记述前朝旧事
`,
    'npcs/teller.yaml': `
npcs:
  - id: npc.teller
    name: 说书人
    description: 眉飞色舞的老先生
    dialogue: dlg.teller_ink
`,
    'dialogues/teller.ink': inkContent,
  };
}

describe('M15-C Ink 风格分支叙事脚本编译器', () => {
  test('支持 Knot/说话人/模板插值/*一次性与+粘性选项/{条件|提示}/~效果/->END 并在引擎跑通闭环', () => {
    const res = compileWorld(
      createBaseInkWorldFiles(`
// 茶楼说书人 Ink 对话
# id: dlg.teller_ink
# start: start
# speaker: 江湖说书人

=== start ===
茶香袅袅，说书人朝 {{player.name}} 微微点头。
* [递上茶钱讨个好彩头] {stat:银两>=10 | 囊中银两不足十两} ~ addStat 银两 -10 ~ giveItem item.tea_token 1 ~ setFlag tipped = true -> secret
+ [听他谈起断碑来历] ~ addClue clue.stele ~ startQuest quest.ink_legend -> lore
+ [抱拳告辞] -> END

=== secret ===
@speaker: 压低嗓音的老先生
多谢客官赏茶！这块茶牌请收好。
~ addStat 声望 5
-> lore

=== lore ===
据传城东古碑藏着一宗前朝秘辛。
+ [记在心中，先行告退] {flag:tipped} -> END
+ [听罢起身离开] -> END
`),
    );

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const dlg = res.bundle.dialogues!['dlg.teller_ink']!;
    expect(dlg).toBeDefined();
    expect(dlg.start).toBe('start');
    expect(dlg.nodes.secret?.speaker).toBe('压低嗓音的老先生');

    // 在纯引擎中完整跑通对话、一次性选项自动消失与物品/属性/任务/线索副作用
    const engine = new Engine(res.bundle, createNewGame(res.bundle, { playerId: 'p1', playerName: '郭靖', seed: 1 }));
    expect(engine.dispatch({ type: 'talk', playerId: 'p1', npc: 'npc.teller' }).ok).toBe(true);

    const view1 = getDialogueView(engine, 'p1')!;
    expect(view1.text).toContain('郭靖');
    expect(view1.choices).toHaveLength(3);
    expect(Boolean(view1.choices[0]!.locked)).toBe(false);

    // 选第 1 项（* 一次性，付钱换茶牌 & flag），进入 secret（自动带出继续 -> lore）
    expect(engine.dispatch({ type: 'choose', playerId: 'p1', choice: 'c1' }).ok).toBe(true);
    const view2 = getDialogueView(engine, 'p1')!;
    expect(view2.nodeId).toBe('secret');
    expect(view2.speaker).toBe('压低嗓音的老先生');
    expect(view2.choices[0]!.id).toBe('continue');
    expect(view2.choices[0]!.text).toBe('继续');

    // 继续跳到 lore，因 tipped=true，{flag:tipped} 分支可见
    expect(engine.dispatch({ type: 'choose', playerId: 'p1', choice: 'continue' }).ok).toBe(true);
    const view3 = getDialogueView(engine, 'p1')!;
    expect(view3.nodeId).toBe('lore');
    expect(view3.choices).toHaveLength(2);
    expect(engine.dispatch({ type: 'choose', playerId: 'p1', choice: 'c2' }).ok).toBe(true);
    expect(getDialogueView(engine, 'p1')).toBeNull();

    // 再次开谈：* 一次性选项已完成并自动隐藏，只剩 2 个 + 选项
    expect(engine.dispatch({ type: 'talk', playerId: 'p1', npc: 'npc.teller' }).ok).toBe(true);
    const viewAgain = getDialogueView(engine, 'p1')!;
    expect(viewAgain.choices).toHaveLength(2);
    expect(engine.state.players.p1!.inventory.find((i) => i.item === 'item.tea_token')?.count).toBe(1);
    expect(engine.state.players.p1!.stats['声望']).toBe(15);
    expect(engine.state.players.p1!.stats['银两']).toBe(10);
  });

  test('检测无效 Knot 跳转、不存在物品引用与重复 Knot 定义并报精准错误', () => {
    const res = compileWorld(
      createBaseInkWorldFiles(`
# id: dlg.teller_ink
=== start ===
测试脚本错误
+ [引用未定义物品] ~ giveItem item.missing 1 -> nowhere
=== start ===
重复节点
`),
    );

    expect(res.ok).toBe(false);
    if (res.ok) return;
    const msgs = res.errors.map((e) => e.message).join('\n');
    expect(msgs).toContain('重复');
    expect(msgs).toContain('item.missing');
    expect(msgs).toContain('nowhere');
  });
});
