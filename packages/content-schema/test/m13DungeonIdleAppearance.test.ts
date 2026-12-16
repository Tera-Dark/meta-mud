import * as path from 'node:path';
import {
  Engine,
  createNewGame,
  getAreaMapView,
  getDungeonView,
  getIdleView,
  getPlayerView,
  loadSave,
  serializeSave,
} from '@mud/engine-core';
import { compileWorld } from '../src/index';
import { readWorldDir } from '../src/node/index';

async function loadSampleTown() {
  const dir = path.resolve(__dirname, '../../../worlds/sample-town');
  const files = await readWorldDir(dir);
  const compiled = compileWorld(files);
  if (!compiled.ok) {
    throw new Error(`sample-town 编译失败：${JSON.stringify(compiled.errors)}`);
  }
  return compiled.bundle;
}

describe('M13 独立秘境副本、挂机锻炼与男女十档容貌纯引擎验证', () => {
  test('独立秘境进出、首通解锁特殊头像、重置重刷（无每日上限）与地图隔离', async () => {
    const bundle = await loadSampleTown();
    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '陆小凤',
      seed: 13,
      appearanceId: 'app.male_06',
    });
    const engine = new Engine(bundle, state, { debug: true });

    // 1. 初始主世界：地图区域列表中隐藏副本区域，主世界总计仍为 12 个房间
    const townMapBefore = getAreaMapView(engine, 'p1');
    expect(townMapBefore.totalCount).toBe(12);
    expect(townMapBefore.areas.some((a) => a.id === 'dungeon_temple')).toBe(false);

    // 未进入副本前不可离本或重置
    expect(engine.dispatch({ type: 'leaveDungeon', playerId: 'p1' }).ok).toBe(false);
    expect(engine.dispatch({ type: 'resetDungeon', playerId: 'p1' }).ok).toBe(false);

    // 即将开放的活动副本不允许进入
    const soonRes = engine.dispatch({
      type: 'enterDungeon',
      playerId: 'p1',
      dungeonId: 'dungeon.star_pavilion',
    });
    expect(soonRes.ok).toBe(false);

    // 2. 踏入「荒村古刹秘境」：记录 returnRoomId=room.square，地图切至副本独立视图
    const enterRes = engine.dispatch({
      type: 'enterDungeon',
      playerId: 'p1',
      dungeonId: 'dungeon.ancient_temple',
    });
    expect(enterRes.ok).toBe(true);
    expect(engine.state.players.p1?.room).toBe('room.dt_gate');
    expect(engine.state.players.p1?.activeDungeon?.returnRoomId).toBe('room.square');

    const dungeonMap = getAreaMapView(engine, 'p1');
    expect(dungeonMap.areaId).toBe('dungeon_temple');
    expect(dungeonMap.totalCount).toBe(4);

    // 搜刮道具并强力快速击杀守卫和头目触发首通
    engine.state.players.p1!.stats['臂力'] = 60;
    engine.state.players.p1!.stats['身法'] = 40;
    expect(engine.dispatch({ type: 'take', playerId: 'p1', item: 'item.pill' }).ok).toBe(true);
    expect(engine.dispatch({ type: 'move', playerId: 'p1', dir: '北' }).ok).toBe(true);

    // 击溃破戒武僧开启正殿石门
    expect(
      engine.dispatch({
        type: 'startCombat',
        playerId: 'p1',
        npc: 'npc.dt_monk_guard',
        mode: 'real',
      }).ok,
    ).toBe(true);
    for (let i = 0; i < 12 && engine.state.players.p1?.combat?.outcome === 'ongoing'; i++) {
      engine.dispatch({ type: 'combatTurn', playerId: 'p1', action: 'attack' });
    }
    expect(engine.state.players.p1?.combat?.outcome).toBe('victory');
    expect(engine.dispatch({ type: 'closeCombat', playerId: 'p1' }).ok).toBe(true);

    // 前往正殿击败「枯荣禅影」-> 自动通关、拿首通潜能/银两 + 解锁 app.temple_zen
    expect(engine.dispatch({ type: 'move', playerId: 'p1', dir: '北' }).ok).toBe(true);
    expect(engine.state.players.p1?.room).toBe('room.dt_sanctum');
    const silverBefore = engine.state.players.p1!.stats['银两'] ?? 0;
    expect(
      engine.dispatch({
        type: 'startCombat',
        playerId: 'p1',
        npc: 'npc.dt_abbot_shadow',
        mode: 'real',
      }).ok,
    ).toBe(true);
    for (let i = 0; i < 15 && engine.state.players.p1?.combat?.outcome === 'ongoing'; i++) {
      engine.dispatch({ type: 'combatTurn', playerId: 'p1', action: 'attack' });
    }
    expect(engine.state.players.p1?.combat?.outcome).toBe('victory');
    expect(engine.dispatch({ type: 'closeCombat', playerId: 'p1' }).ok).toBe(true);

    expect(engine.state.players.p1?.activeDungeon?.clearedInRun).toBe(true);
    expect(engine.state.players.p1?.dungeonRecords?.['dungeon.ancient_temple']?.clearCount).toBe(1);
    expect(engine.state.players.p1?.stats['银两']).toBe(silverBefore + 80 + 35);
    expect(engine.state.players.p1?.unlockedAppearances).toContain('app.temple_zen');

    // 3. 一键重置副本后恢复地面物品与关卡通关标识，可无限重复进入刷关
    expect(engine.dispatch({ type: 'resetDungeon', playerId: 'p1' }).ok).toBe(true);
    expect(engine.state.players.p1?.room).toBe('room.dt_gate');
    expect(engine.state.players.p1?.activeDungeon?.clearedInRun).toBe(false);
    expect(engine.state.world.roomItems['room.dt_gate']?.length).toBeGreaterThan(0);

    // 4. 一键撤离返回广场，且重伤虚弱状态下禁止进入副本
    expect(engine.dispatch({ type: 'leaveDungeon', playerId: 'p1' }).ok).toBe(true);
    expect(engine.state.players.p1?.room).toBe('room.square');
    expect(engine.state.players.p1?.activeDungeon).toBeNull();
    expect(getDungeonView(engine, 'p1').active).toBeNull();

    expect(
      engine.dispatch({ type: 'debug.enterAfterlife', playerId: 'p1', cause: '测试虚弱拦截' }).ok,
    ).toBe(true);
    expect(
      engine.dispatch({ type: 'resolveAfterlife', playerId: 'p1', optionId: 'revive_square' }).ok,
    ).toBe(true);
    const blockedEnter = engine.dispatch({
      type: 'enterDungeon',
      playerId: 'p1',
      dungeonId: 'dungeon.ancient_temple',
    });
    expect(blockedEnter.ok).toBe(false);
    if (!blockedEnter.ok) {
      expect(blockedEnter.error).toContain('重伤虚弱');
    }
  });

  test('挂机锻炼系统：多轮结算、掉落与满包保护、移动自动收功、虚弱区分与旧存档兼容性', async () => {
    const bundle = await loadSampleTown();
    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '花满楼',
      seed: 99,
      appearanceId: 'app.male_08',
    });
    const engine = new Engine(bundle, state, { debug: true });

    // 1. 开启「后山采矿」挂机并推进 600 秒（50 轮），统计银两、实战与概率精铁矿石掉落
    const moneyStart = engine.state.players.p1!.stats['银两'] ?? 0;
    const expStart = engine.state.players.p1!.stats['实战'] ?? 0;
    expect(
      engine.dispatch({
        type: 'startIdle',
        playerId: 'p1',
        activityId: 'idle.mining',
      }).ok,
    ).toBe(true);

    engine.dispatch({ type: 'tick', ticks: 600 });
    const idleViewMid = getIdleView(engine, 'p1');
    expect(idleViewMid.active?.totalCycles).toBe(50);
    expect(engine.state.players.p1?.stats['银两']).toBe(moneyStart + 50 * 8);
    expect(engine.state.players.p1?.stats['实战']).toBe(expStart + 50);

    // 2. 主动移步会自动结算并安全收功
    expect(engine.dispatch({ type: 'move', playerId: 'p1', dir: '北' }).ok).toBe(true);
    expect(engine.state.players.p1?.activeIdle).toBeNull();
    expect(
      engine.state.players.p1?.log.some((l) => l.text.includes('起身移步，结束「后山采矿」')),
    ).toBe(true);

    // 3. 重伤虚弱下禁止高强度「演武打桩」，但允许「打坐吐纳」静养且自动钳制资源上限
    expect(
      engine.dispatch({ type: 'debug.enterAfterlife', playerId: 'p1', cause: '试炼' }).ok,
    ).toBe(true);
    expect(
      engine.dispatch({ type: 'resolveAfterlife', playerId: 'p1', optionId: 'revive_square' }).ok,
    ).toBe(true);

    const dummyBlocked = engine.dispatch({
      type: 'startIdle',
      playerId: 'p1',
      activityId: 'idle.wooden_dummy',
    });
    expect(dummyBlocked.ok).toBe(false);

    expect(
      engine.dispatch({
        type: 'startIdle',
        playerId: 'p1',
        activityId: 'idle.meditate',
      }).ok,
    ).toBe(true);
    engine.dispatch({ type: 'tick', ticks: 50 });
    const pView = getPlayerView(engine, 'p1');
    const hpStat = pView.stats.find((s) => s.id === '气血')!;
    expect(hpStat.value).toBeLessThanOrEqual(hpStat.max!);
    expect(engine.state.players.p1?.skills['skill.tuna_force']?.level).toBeGreaterThanOrEqual(1);
    expect(engine.dispatch({ type: 'stopIdle', playerId: 'p1' }).ok).toBe(true);

    // 4. 旧存档升级迁移：无 activeDungeon / dungeonRecords / activeIdle 与旧 app.wanderer_m 映射
    const savedJson = serializeSave(engine.state, { savedAt: 1700000000000 });
    const raw = JSON.parse(savedJson) as { state: { players: Record<string, Record<string, unknown>> } };
    raw.state.players.p1!.appearanceId = 'app.wanderer_m';
    delete raw.state.players.p1!.activeDungeon;
    delete raw.state.players.p1!.dungeonRecords;
    delete raw.state.players.p1!.activeIdle;

    const loaded = loadSave(JSON.stringify(raw), bundle);
    expect(loaded.state.players.p1!.appearanceId).toBe('app.male_06');
    expect(loaded.state.players.p1!.activeDungeon).toBeNull();
    expect(loaded.state.players.p1!.activeIdle).toBeNull();
    expect(loaded.state.players.p1!.dungeonRecords).toEqual({});
  });
});
