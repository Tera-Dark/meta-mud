import type {
  Id,
  StatusBlockedAction,
  StatusEffectDef,
  WorldBundle,
} from '../content/types';
import type { EffectContext } from '../engine/context';
import type { PlayerState } from '../state/types';
import { getStat, getStatMax } from './stats';

/**
 * 查找世界中配置的定时状态定义。
 */
export function findStatusDef(
  bundle: WorldBundle,
  statusId: Id,
): StatusEffectDef | undefined {
  return bundle.manifest.statusEffects?.find((s) => s.id === statusId);
}

/**
 * 为指定玩家施加或刷新定时状态（纯确定性，仅使用 world.tick）。
 */
export function applyPlayerStatus(
  ctx: EffectContext,
  statusId: Id,
  durationOverride?: number,
  customMessage?: string,
): boolean {
  const def = findStatusDef(ctx.bundle, statusId);
  if (!def) {
    return false;
  }
  const duration = Math.max(
    1,
    Math.floor(durationOverride ?? def.durationTicks),
  );
  const nowTick = ctx.state.world.tick;
  const expiresAtTick = nowTick + duration;

  ctx.emit({
    type: 'statusApplied',
    playerId: ctx.playerId,
    statusId: def.id,
    appliedAtTick: nowTick,
    expiresAtTick,
  });

  const minutes = Math.round(duration / 60);
  const durLabel =
    duration % 60 === 0 && minutes >= 1
      ? `${minutes} 分钟`
      : `${duration} 秒`;
  const text =
    customMessage && customMessage.length > 0
      ? customMessage
      : `你陷入「${def.name}」状态（持续 ${durLabel}）${def.cureHint ? `：${def.cureHint}` : '。'}`;
  ctx.emit({
    type: 'log',
    playerId: ctx.playerId,
    text,
    style: def.severity === 'debuff' ? 'error' : 'important',
  });
  return true;
}

/**
 * 清除指定玩家身上的某项状态，并输出对应提示日志。
 */
export function clearPlayerStatus(
  ctx: EffectContext,
  statusId: Id,
  reason: 'expired' | 'cured',
  customMessage?: string,
): boolean {
  const player = ctx.state.players[ctx.playerId];
  if (
    !player?.statuses ||
    !Object.hasOwn(player.statuses, statusId)
  ) {
    return false;
  }
  const def = findStatusDef(ctx.bundle, statusId);
  ctx.emit({
    type: 'statusRemoved',
    playerId: ctx.playerId,
    statusId,
    reason,
  });
  const text =
    customMessage && customMessage.length > 0
      ? customMessage
      : reason === 'cured'
        ? `经调理医治，「${def?.name ?? statusId}」状态已彻底痊愈！`
        : `随着静养调息，「${def?.name ?? statusId}」状态已自然消退。`;
  ctx.emit({
    type: 'log',
    playerId: ctx.playerId,
    text,
    style: 'important',
  });
  return true;
}

/**
 * 检查当前玩家身上的状态是否禁止执行目标动作，受限则返还提示文本。
 */
export function checkActionBlockedByStatus(
  bundle: WorldBundle,
  player: PlayerState,
  action: StatusBlockedAction,
): string | undefined {
  const statuses = player.statuses;
  if (!statuses) {
    return undefined;
  }
  for (const record of Object.values(statuses)) {
    const def = findStatusDef(bundle, record.statusId);
    if (!def?.blockedActions || !def.blockedActions.includes(action)) {
      continue;
    }
    return (
      def.blockedMessage ??
      `你此刻正处于「${def.name}」状态，暂时无法进行此项行动。${def.cureHint ?? ''}`
    );
  }
  return undefined;
}

/**
 * 在时间推进后检查并清除所有已到期的玩家状态。
 */
export function expirePlayerStatuses(ctx: EffectContext): void {
  const nowTick = ctx.state.world.tick;
  for (const player of Object.values(ctx.state.players)) {
    if (!player.statuses) {
      continue;
    }
    const entries = Object.values(player.statuses);
    for (const rec of entries) {
      if (nowTick >= rec.expiresAtTick) {
        const def = findStatusDef(ctx.bundle, rec.statusId);
        ctx.emit({
          type: 'statusRemoved',
          playerId: player.id,
          statusId: rec.statusId,
          reason: 'expired',
        });
        ctx.emit({
          type: 'log',
          playerId: player.id,
          text: `经过一番调息静养，「${def?.name ?? rec.statusId}」状态已自然消退，周身重归清明！`,
          style: 'important',
        });
      }
    }
  }
}

/**
 * 汇总当前玩家活跃状态带来的伤害输出或承受倍率。
 */
export function computeStatusDamageMultiplier(
  bundle: WorldBundle,
  player: Pick<PlayerState, 'statuses'>,
  role: 'attacker' | 'defender',
): number {
  let mul = 1;
  if (!player.statuses) {
    return mul;
  }
  for (const rec of Object.values(player.statuses)) {
    const def = findStatusDef(bundle, rec.statusId);
    if (!def) {
      continue;
    }
    const factor = role === 'attacker' ? def.damageOutMul : def.damageInMul;
    if (typeof factor === 'number' && Number.isFinite(factor) && factor >= 0) {
      mul *= factor;
    }
  }
  return mul;
}

/**
 * 汇总当前玩家活跃状态带来的受击反伤总比例。
 */
export function computeStatusReflectRatio(
  bundle: WorldBundle,
  player: Pick<PlayerState, 'statuses'>,
): number {
  let ratio = 0;
  if (!player.statuses) {
    return ratio;
  }
  for (const rec of Object.values(player.statuses)) {
    const def = findStatusDef(bundle, rec.statusId);
    if (
      def &&
      typeof def.reflectRatio === 'number' &&
      Number.isFinite(def.reflectRatio) &&
      def.reflectRatio > 0
    ) {
      ratio += def.reflectRatio;
    }
  }
  return ratio;
}

/**
 * 在时间推进后结算活跃状态的周期性资源变化（如持续损耗/回复）以及休养区房间的定时恢复。
 */
export function processStatusTicks(ctx: EffectContext): void {
  const nowTick = ctx.state.world.tick;
  for (const player of Object.values(ctx.state.players)) {
    if (player.statuses) {
      for (const rec of Object.values(player.statuses)) {
        if (nowTick >= rec.expiresAtTick) {
          continue;
        }
        const def = findStatusDef(ctx.bundle, rec.statusId);
        if (!def?.tickInterval || def.tickInterval <= 0 || !def.tickStats) {
          continue;
        }
        const elapsed = nowTick - rec.appliedAtTick;
        if (elapsed <= 0 || elapsed % def.tickInterval !== 0) {
          continue;
        }

        let changed = false;
        for (const [statId, delta] of Object.entries(def.tickStats)) {
          const statDef = ctx.bundle.manifest.stats.find((s) => s.id === statId);
          if (!statDef || statDef.kind === 'derived' || delta === 0) {
            continue;
          }
          const cur = getStat(ctx.bundle, player, statId);
          let nextVal = cur + delta;
          if (statDef.kind === 'resource') {
            const minVal = statDef.min ?? 0;
            const maxVal = getStatMax(ctx.bundle, player, statId);
            nextVal = Math.max(minVal, Math.min(maxVal, nextVal));
          } else {
            if (statDef.min !== undefined) {
              nextVal = Math.max(statDef.min, nextVal);
            }
            if (statDef.max !== undefined) {
              const maxLimit = Number(statDef.max);
              if (Number.isFinite(maxLimit)) {
                nextVal = Math.min(maxLimit, nextVal);
              }
            }
          }
          if (nextVal !== cur) {
            ctx.emit({
              type: 'statSet',
              playerId: player.id,
              stat: statId,
              value: nextVal,
            });
            changed = true;
          }
        }

        if (changed && def.tickMessage) {
          ctx.emit({
            type: 'log',
            playerId: player.id,
            text: def.tickMessage,
            style: def.severity === 'debuff' ? 'error' : 'system',
          });
        }
      }
    }

    // 房间行为 rest_regen：休养区每 10 tick 为非战斗玩家回复少量生存资源
    const room = Object.hasOwn(ctx.bundle.rooms, player.room)
      ? ctx.bundle.rooms[player.room]
      : undefined;
    if (
      room?.behaviors?.includes('rest_regen') &&
      nowTick > 0 &&
      nowTick % 10 === 0 &&
      !player.afterlife?.active &&
      !player.activeIdle &&
      !(player.combat && player.combat.outcome === 'ongoing')
    ) {
      let rested = false;
      for (const statDef of ctx.bundle.manifest.stats) {
        if (statDef.kind !== 'resource') {
          continue;
        }
        const cur = getStat(ctx.bundle, player, statDef.id);
        const maxVal = getStatMax(ctx.bundle, player, statDef.id);
        if (cur < maxVal) {
          ctx.emit({
            type: 'statSet',
            playerId: player.id,
            stat: statDef.id,
            value: Math.min(maxVal, cur + 2),
          });
          rested = true;
        }
      }
      if (rested) {
        ctx.emit({
          type: 'log',
          playerId: player.id,
          text: `在「${room.name}」静憩调息，精神与体魄有所恢复。`,
          style: 'system',
        });
      }
    }
  }
}
