import type { DungeonDef, Id, WorldBundle } from '../content/types';
import type { EffectContext } from '../engine/context';
import { requirePlayer } from '../engine/events';
import type { PlayerState } from '../state/types';
import { stopIdleActivity } from './idle';
import { checkActionBlockedByStatus } from './status';

/**
 * 判断两名玩家是否处于同一可见实例作用域（主世界或相同秘境 instanceId）。
 */
export function isSameVisibleInstance(
  a: Pick<PlayerState, 'activeDungeon'>,
  b: Pick<PlayerState, 'activeDungeon'>,
): boolean {
  const instA = a.activeDungeon?.instanceId;
  const instB = b.activeDungeon?.instanceId;
  if (instA || instB) {
    return instA !== undefined && instA === instB;
  }
  return true;
}

/**
 * 查找指定 ID 的秘境副本定义。
 */
export function findDungeonDef(
  bundle: WorldBundle,
  dungeonId: Id,
): DungeonDef | undefined {
  return bundle.manifest.dungeons?.find((d) => d.id === dungeonId);
}

/**
 * 判断玩家当前是否处于副本区域房间内（用于兼容直接传送或异常位置）。
 */
export function isRoomInDungeonArea(bundle: WorldBundle, roomId: Id): boolean {
  const room = Object.hasOwn(bundle.rooms, roomId) ? bundle.rooms[roomId] : undefined;
  if (!room) {
    return false;
  }
  const area = Object.hasOwn(bundle.areas, room.area)
    ? bundle.areas[room.area]
    : undefined;
  return area?.isDungeon === true;
}

/**
 * 进入独立秘境副本实例：校验条件、结算挂机、重置副本房间并传送至副本入口。
 */
export function enterDungeon(
  ctx: EffectContext,
  dungeonId: Id,
): string | undefined {
  const player = requirePlayer(ctx.state, ctx.playerId);
  if (player.afterlife?.active) {
    return '你此刻正身处往生境，请先完成轮回或还魂抉择。';
  }
  if (player.combat && player.combat.outcome === 'ongoing') {
    return '激战正酣，无法直接踏入秘境。';
  }
  if (player.activeDialogue) {
    return '请先结束当前交谈再动身前往秘境。';
  }
  if (player.activeDungeon) {
    return '你此刻已身处秘境之中，可先「重置本副本」或「撤离回镇」后再试。';
  }

  const def = findDungeonDef(ctx.bundle, dungeonId);
  if (!def) {
    return `未知秘境：${dungeonId}`;
  }
  if (def.comingSoon) {
    return `秘境「${def.name}」尚在筹备开放中，敬请期待！`;
  }

  const statusBlock = checkActionBlockedByStatus(ctx.bundle, player, 'dungeon');
  if (statusBlock) {
    return statusBlock;
  }

  if (def.requires && def.requires.length > 0) {
    for (let i = 0; i < def.requires.length; i += 1) {
      if (!ctx.check(def.requires[i]!)) {
        const hint = def.requirementHints?.[i];
        return hint
          ? `未满足进入条件：${hint}`
          : `尚未达到进入「${def.name}」的前置条件。`;
      }
    }
  }

  const record = player.dungeonRecords?.[def.id];
  if (
    def.cooldownTicks &&
    def.cooldownTicks > 0 &&
    record?.lastEnteredAtTick !== undefined
  ) {
    const elapsed = ctx.state.world.tick - record.lastEnteredAtTick;
    if (elapsed < def.cooldownTicks) {
      const remain = def.cooldownTicks - elapsed;
      return `秘境气息尚在平复中，还需等待 ${remain} 秒方能再度进入。`;
    }
  }

  if (!Object.hasOwn(ctx.bundle.rooms, def.entryRoom)) {
    return `秘境入口地点不存在：${def.entryRoom}`;
  }

  if (player.activeIdle) {
    stopIdleActivity(ctx, 'dungeon');
  }

  const returnRoomId = isRoomInDungeonArea(ctx.bundle, player.room)
    ? ctx.bundle.manifest.start.room
    : player.room;

  ctx.emit({
    type: 'dungeonEntered',
    playerId: ctx.playerId,
    dungeonId: def.id,
    entryRoom: def.entryRoom,
    returnRoomId,
    tick: ctx.state.world.tick,
  });

  ctx.emit({
    type: 'log',
    playerId: ctx.playerId,
    text: `你踏入独立秘境【${def.name}】！可自由探索与重置关卡，随时可一键撤离返回原处。`,
    style: 'important',
  });
  return undefined;
}

/**
 * 撤离当前秘境副本，返回进入前所处的主世界地点。
 */
export function leaveDungeon(ctx: EffectContext): string | undefined {
  const player = requirePlayer(ctx.state, ctx.playerId);
  const active = player.activeDungeon;
  if (!active) {
    return '你当前并不在秘境之中。';
  }
  if (player.combat && player.combat.outcome === 'ongoing') {
    return '请先结束或撤出当前较量再离开秘境。';
  }
  if (player.activeIdle) {
    stopIdleActivity(ctx, 'dungeon');
  }

  const def = findDungeonDef(ctx.bundle, active.dungeonId);
  const returnRoomId = Object.hasOwn(ctx.bundle.rooms, active.returnRoomId)
    ? active.returnRoomId
    : ctx.bundle.manifest.start.room;

  ctx.emit({
    type: 'dungeonLeft',
    playerId: ctx.playerId,
    dungeonId: active.dungeonId,
    returnRoomId,
  });

  const destName = ctx.bundle.rooms[returnRoomId]?.name ?? returnRoomId;
  ctx.emit({
    type: 'log',
    playerId: ctx.playerId,
    text: `你从秘境「${def?.name ?? active.dungeonId}」安全撤离，回到了「${destName}」。`,
    style: 'system',
  });
  return undefined;
}

/**
 * 在秘境内部重置当前副本机关、掉落与头目进度并传回入口重刷。
 */
export function resetActiveDungeon(ctx: EffectContext): string | undefined {
  const player = requirePlayer(ctx.state, ctx.playerId);
  const active = player.activeDungeon;
  if (!active) {
    return '仅可在秘境内部执行重置。';
  }
  if (player.combat && player.combat.outcome === 'ongoing') {
    return '交战中无法重置秘境，请先分出胜负或脱身。';
  }
  const def = findDungeonDef(ctx.bundle, active.dungeonId);
  if (!def) {
    return '当前秘境定义已失效，建议先撤离返回主世界。';
  }
  if (player.activeIdle) {
    stopIdleActivity(ctx, 'dungeon');
  }

  ctx.emit({
    type: 'dungeonReset',
    playerId: ctx.playerId,
    dungeonId: def.id,
    entryRoom: def.entryRoom,
    tick: ctx.state.world.tick,
  });

  ctx.emit({
    type: 'log',
    playerId: ctx.playerId,
    text: `秘境「${def.name}」灵机流转重置，关卡守卫与秘藏已全部恢复如初！`,
    style: 'important',
  });
  return undefined;
}

/**
 * 检查当前活跃秘境是否满足通关条件（击败头目或触发通关印记），若达成则发放首通/重复奖励并解锁对应容貌。
 */
export function checkAndCompleteActiveDungeon(
  ctx: EffectContext,
  defeatedNpcId?: Id,
): boolean {
  const player = requirePlayer(ctx.state, ctx.playerId);
  const active = player.activeDungeon;
  if (!active || active.clearedInRun) {
    return false;
  }

  const def = findDungeonDef(ctx.bundle, active.dungeonId);
  if (!def) {
    return false;
  }

  const matchedBoss =
    def.bossNpcId !== undefined && defeatedNpcId === def.bossNpcId;
  const matchedFlag =
    def.clearFlag !== undefined && Boolean(player.flags[def.clearFlag]);

  if (!matchedBoss && !matchedFlag) {
    return false;
  }

  const prevClearCount = player.dungeonRecords?.[def.id]?.clearCount ?? 0;
  const isFirstClear = prevClearCount === 0;

  ctx.emit({
    type: 'dungeonCleared',
    playerId: ctx.playerId,
    dungeonId: def.id,
    tick: ctx.state.world.tick,
  });

  ctx.emit({
    type: 'log',
    playerId: ctx.playerId,
    text: isFirstClear
      ? `破关大捷！你首次通关秘境【${def.name}】！`
      : `秘境【${def.name}】再度通关（累计 ${prevClearCount + 1} 次）！`,
    style: 'important',
  });

  if (isFirstClear && def.firstClearRewards && def.firstClearRewards.length > 0) {
    ctx.run(def.firstClearRewards);
  }
  if (def.repeatRewards && def.repeatRewards.length > 0) {
    ctx.run(def.repeatRewards);
  }

  const latestPlayer = requirePlayer(ctx.state, ctx.playerId);
  for (const app of ctx.bundle.manifest.appearances ?? []) {
    if (
      app.category === 'special' &&
      !latestPlayer.unlockedAppearances?.includes(app.id) &&
      app.unlockIf &&
      ctx.check(app.unlockIf)
    ) {
      ctx.emit({
        type: 'appearanceUnlocked',
        playerId: ctx.playerId,
        appearanceId: app.id,
      });
      ctx.emit({
        type: 'log',
        playerId: ctx.playerId,
        text: `通关嘉奖！你解锁了专属人物容貌：「${app.name}」！`,
        style: 'important',
      });
    }
  }

  return true;
}
