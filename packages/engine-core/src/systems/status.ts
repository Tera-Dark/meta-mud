import type {
  Id,
  StatusBlockedAction,
  StatusEffectDef,
  WorldBundle,
} from '../content/types';
import type { EffectContext } from '../engine/context';
import type { PlayerState } from '../state/types';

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
