import * as path from 'node:path';
import {
  Engine,
  createNewGame,
  findPathToRoom,
  getAreaMapView,
  getClueView,
  getDialogueView,
  getQuestView,
  getRoomView,
  parseTextCommand,
} from '@mud/engine-core';
import { compileWorld } from '../src/index';
import { readWorldDir } from '../src/node/index';

describe('试炼小镇世界包端到端测试', () => {
  test('编译无误、支持八方向探索迷雾并能走通主流程', async () => {
    const worldDir = path.resolve(__dirname, '../../../worlds/sample-town');
    const files = await readWorldDir(worldDir);
    const compiled = compileWorld(files);

    expect(compiled.warnings).toEqual([]);
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) {
      throw new Error('编译失败');
    }

    const { bundle } = compiled;
    expect(bundle.manifest.id).toBe('sample-town');
    expect(bundle.manifest.name).toBe('试炼小镇');
    expect(bundle.manifest.onboarding?.steps).toHaveLength(8);
    expect(bundle.manifest.theme?.colors).toBeDefined();
    expect(bundle.manifest.terms).toEqual({
      inventory: '行囊',
      character: '人物',
      skills: '武学',
      scene: '场景',
      map: '地图',
      quests: '任务',
      clues: '线索',
      system: '系统',
    });

    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '少侠',
      seed: 1,
    });
    const engine = new Engine(bundle, state);

    // 初始迷雾：地窖不可见
    const initialMap = getAreaMapView(engine, 'p1');
    expect(initialMap.areaDescription).toBeTruthy();
    expect(initialMap.nodes.some((n) => n.id === 'room.cellar')).toBe(false);
    expect(initialMap.visitedCount).toBe(1);
    expect(initialMap.totalCount).toBe(12);

    // 测试斜向八方向移动：东北铁匠铺 → 西南广场 → 西北古井院落 → 东南广场 → 东南茶寮 → 西北广场
    const compassMoves = ['东北', '西南', '西北', '东南', '东南', '西北'];
    for (const dir of compassMoves) {
      const res = engine.dispatch({ type: 'move', playerId: 'p1', dir });
      expect(res.ok, `方向 ${dir} 移动失败`).toBe(true);
    }
    expect(engine.state.players.p1?.room).toBe('room.square');

    // 继续主线：拿剑、拿火折子、点折子、探地窖、取钥匙、开城门
    const commands = [
      { type: 'move', playerId: 'p1', dir: '北' },
      { type: 'take', playerId: 'p1', item: 'item.sword' },
      { type: 'take', playerId: 'p1', item: 'item.torch' },
      { type: 'equip', playerId: 'p1', item: 'item.sword' },
      { type: 'move', playerId: 'p1', dir: '南' },
      { type: 'use', playerId: 'p1', item: 'item.torch' },
      { type: 'move', playerId: 'p1', dir: '下' },
      { type: 'take', playerId: 'p1', item: 'item.key' },
      { type: 'move', playerId: 'p1', dir: '上' },
      { type: 'move', playerId: 'p1', dir: '东' },
    ] as const;

    for (const cmd of commands) {
      const res = engine.dispatch(cmd);
      expect(res.ok, `指令失败：${JSON.stringify(cmd)} -> ${res.ok ? '' : res.error}`).toBe(true);
    }

    expect(engine.state.players.p1?.room).toBe('room.gate');

    const mapAfter = getAreaMapView(engine, 'p1');
    expect(mapAfter.nodes.some((n) => n.id === 'room.cellar' && n.visited)).toBe(true);

    const roomView = getRoomView({ bundle, state: engine.state }, 'p1');
    expect(roomView.id).toBe('room.gate');
    expect(roomView.items).toContainEqual(
      expect.objectContaining({
        item: 'item.pill',
        name: '金创药',
        count: 3,
      }),
    );
  });

  test('M2 完整叙事探索闭环：对话、多阶段任务、线索本、古碑口令、古井用绳、地窖顺序机关与 NPC 日程', async () => {
    const worldDir = path.resolve(__dirname, '../../../worlds/sample-town');
    const files = await readWorldDir(worldDir);
    const compiled = compileWorld(files);
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) {
      throw new Error('编译失败');
    }
    const { bundle } = compiled;
    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '少侠',
      seed: 7,
    });
    const engine = new Engine(bundle, state);

    // 1. 广场搜寻与命令行解析
    const searchParsed = parseTextCommand('搜寻', {
      bundle,
      state: engine.state,
      playerId: 'p1',
    });
    expect(searchParsed.ok).toBe(true);
    if (searchParsed.ok) {
      expect(engine.dispatch(searchParsed.command).ok).toBe(true);
    }

    // 2. 去客栈与店小二对话接取任务与第一条线索，顺便取火折子
    expect(engine.dispatch({ type: 'move', playerId: 'p1', dir: '北' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'talk', playerId: 'p1', npc: 'npc.waiter' }).ok).toBe(true);
    const dlgWaiter = getDialogueView(engine, 'p1');
    expect(dlgWaiter?.speaker).toBe('店小二');
    expect(engine.dispatch({ type: 'choose', playerId: 'p1', choice: 'ask_rumor' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'closeDialogue', playerId: 'p1' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'take', playerId: 'p1', item: 'item.torch' }).ok).toBe(true);

    let questView = getQuestView(engine, 'p1');
    expect(questView.active).toHaveLength(1);
    expect(questView.active[0]?.stageId).toBe('inquire');

    // 3. 返回广场再到长街找说书先生询问石碑口令（阶段一自动推进到阶段二）
    expect(engine.dispatch({ type: 'move', playerId: 'p1', dir: '南' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'move', playerId: 'p1', dir: '南' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'talk', playerId: 'p1', npc: 'npc.storyteller' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'choose', playerId: 'p1', choice: 'ask_stele' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'closeDialogue', playerId: 'p1' }).ok).toBe(true);

    questView = getQuestView(engine, 'p1');
    expect(questView.active[0]?.stageId).toBe('explore_clues');

    // 4. 回广场：石碑输入口令「松风」并用火折子发现地窖
    expect(engine.dispatch({ type: 'move', playerId: 'p1', dir: '北' }).ok).toBe(true);
    expect(
      engine.dispatch({
        type: 'puzzleAnswer',
        playerId: 'p1',
        prop: 'prop.square.stele',
        answer: '松风',
      }).ok,
    ).toBe(true);
    expect(engine.dispatch({ type: 'use', playerId: 'p1', item: 'item.torch' }).ok).toBe(true);

    // 5. 东北去铁匠铺取麻绳井绳，西到客栈再西到古井用绳打捞
    expect(engine.dispatch({ type: 'move', playerId: 'p1', dir: '东北' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'take', playerId: 'p1', item: 'item.rope' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'move', playerId: 'p1', dir: '西' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'move', playerId: 'p1', dir: '西' }).ok).toBe(true);
    expect(
      engine.dispatch({
        type: 'useOn',
        playerId: 'p1',
        item: 'item.rope',
        target: 'prop.well.ancient_well',
        targetKind: 'prop',
      }).ok,
    ).toBe(true);

    questView = getQuestView(engine, 'p1');
    expect(questView.active[0]?.stageId).toBe('solve_cellar');

    // 6. 东南回广场，下地窖依序按下「青龙 -> 白虎 -> 朱雀」完成任务
    expect(engine.dispatch({ type: 'move', playerId: 'p1', dir: '东南' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'move', playerId: 'p1', dir: '下' }).ok).toBe(true);
    for (const step of ['青龙', '白虎', '朱雀']) {
      expect(
        engine.dispatch({
          type: 'puzzleStep',
          playerId: 'p1',
          prop: 'prop.cellar.mechanism',
          step,
        }).ok,
      ).toBe(true);
    }

    questView = getQuestView(engine, 'p1');
    expect(questView.active).toHaveLength(0);
    expect(questView.completed).toHaveLength(1);
    expect(questView.completed[0]?.id).toBe('quest.old_secret');

    const clueView = getClueView(engine, 'p1');
    expect(clueView.clues.length).toBeGreaterThanOrEqual(3);

    // 7. NPC 时辰日程切换：从 startHour=4 推进 4 小时到 8 时（申时），说书先生迁往松风茶寮
    const moveRes = engine.dispatch({ type: 'move', playerId: 'p1', dir: '上' });
    expect(moveRes.ok).toBe(true);
    engine.dispatch({ type: 'tick', ticks: 4 * bundle.manifest.time.ticksPerHour });
    expect(engine.dispatch({ type: 'move', playerId: 'p1', dir: '东南' }).ok).toBe(true);
    const teaView = getRoomView(engine, 'p1');
    expect(teaView.npcs.some((n) => n.id === 'npc.storyteller')).toBe(true);

    // 8. 商店购花雕 -> 铁匠铺赠花雕涨好感 -> 请教锻体臂力 +1 -> BFS 寻路回广场
    const pathBackSquare = findPathToRoom(engine, 'p1', 'room.square');
    expect(pathBackSquare.ok).toBe(true);
    if (pathBackSquare.ok) {
      for (const dir of pathBackSquare.dirs) {
        expect(engine.dispatch({ type: 'move', playerId: 'p1', dir }).ok).toBe(true);
      }
    }
    expect(engine.state.players.p1?.room).toBe('room.square');
    expect(engine.dispatch({ type: 'move', playerId: 'p1', dir: '北' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'buy', playerId: 'p1', npc: 'npc.waiter', item: 'item.wine' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'move', playerId: 'p1', dir: '东' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'gift', playerId: 'p1', npc: 'npc.blacksmith', item: 'item.wine' }).ok).toBe(true);
    const strBefore = engine.state.players.p1?.stats['臂力'] ?? 0;
    expect(engine.dispatch({ type: 'npcAction', playerId: 'p1', npc: 'npc.blacksmith', action: 'forge_training' }).ok).toBe(true);
    expect(engine.state.players.p1?.stats['臂力']).toBe(strBefore + 1);
  });

  test('M3 武学体系、武器模板切换与城门路霸实战闭环', async () => {
    const worldDir = path.resolve(__dirname, '../../../worlds/sample-town');
    const files = await readWorldDir(worldDir);
    const compiled = compileWorld(files);
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) throw new Error('编译失败');

    const { bundle } = compiled;
    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '令狐冲',
      seed: 42,
    });
    const engine = new Engine(bundle, state);

    // 1. 初始拥有 3 门武学，且可无限次演练升级（无每日次数上限）
    for (let i = 0; i < 6; i++) {
      expect(engine.dispatch({ type: 'practiceSkill', playerId: 'p1', skill: 'skill.songfeng_sword' }).ok).toBe(true);
    }
    expect(engine.state.players.p1?.skills['skill.songfeng_sword']?.level).toBeGreaterThan(1);

    // 2. 向说书先生购入《破风刀谱》研习并激发
    expect(engine.dispatch({ type: 'move', playerId: 'p1', dir: '南' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'buy', playerId: 'p1', npc: 'npc.storyteller', item: 'item.manual_blade' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'use', playerId: 'p1', item: 'item.manual_blade' }).ok).toBe(true);
    expect(engine.state.players.p1?.skills['skill.wind_blade']).toBeDefined();
    expect(engine.dispatch({ type: 'equipSkill', playerId: 'p1', skill: 'skill.wind_blade' }).ok).toBe(true);

    // 3. 回广场再前往铁匠铺购买并装备柳叶单刀
    expect(engine.dispatch({ type: 'move', playerId: 'p1', dir: '北' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'move', playerId: 'p1', dir: '东北' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'buy', playerId: 'p1', npc: 'npc.blacksmith', item: 'item.sabre' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'equip', playerId: 'p1', item: 'item.sabre' }).ok).toBe(true);

    // 与老铁匠切磋两回合后撤退
    expect(engine.dispatch({ type: 'startCombat', playerId: 'p1', npc: 'npc.blacksmith', mode: 'spar' }).ok).toBe(true);
    expect(engine.state.players.p1?.combat?.playerDefending).toBe(false);
    expect(engine.dispatch({ type: 'combatTurn', playerId: 'p1', action: 'attack' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'combatTurn', playerId: 'p1', action: 'flee' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'closeCombat', playerId: 'p1' }).ok).toBe(true);

    // 4. 先去客栈拿火折子探地窖拿城门铜钥匙，同时多次演练刀法与内功后前往城门击败蒙面路霸
    for (let i = 0; i < 45; i++) {
      engine.dispatch({ type: 'practiceSkill', playerId: 'p1', skill: 'skill.wind_blade' });
      engine.dispatch({ type: 'practiceSkill', playerId: 'p1', skill: 'skill.tuna_force' });
    }
    engine.dispatch({ type: 'use', playerId: 'p1', item: 'item.pill' });
    expect(engine.dispatch({ type: 'move', playerId: 'p1', dir: '西南' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'move', playerId: 'p1', dir: '北' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'take', playerId: 'p1', item: 'item.torch' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'move', playerId: 'p1', dir: '南' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'use', playerId: 'p1', item: 'item.torch' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'move', playerId: 'p1', dir: '下' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'take', playerId: 'p1', item: 'item.key' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'move', playerId: 'p1', dir: '上' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'move', playerId: 'p1', dir: '东' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'startCombat', playerId: 'p1', npc: 'npc.bandit', mode: 'real' }).ok).toBe(true);

    let turns = 0;
    while (engine.state.players.p1?.combat?.outcome === 'ongoing' && turns < 30) {
      const resFinisher = engine.dispatch({ type: 'combatTurn', playerId: 'p1', action: 'skill', moveId: 'move.blade_moon' });
      if (!resFinisher.ok && engine.state.players.p1?.combat?.outcome === 'ongoing') {
        engine.dispatch({ type: 'combatTurn', playerId: 'p1', action: 'attack' });
      }
      turns += 1;
    }

    expect(engine.state.players.p1?.combat?.outcome).toBe('victory');
    expect(engine.state.players.p1?.flags.bandit_defeated).toBe(true);
    expect(engine.dispatch({ type: 'closeCombat', playerId: 'p1' }).ok).toBe(true);
  });
});
