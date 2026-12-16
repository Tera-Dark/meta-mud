import type { Id, IdleActivityDef, WorldBundle } from '../content/types';
import type { EffectContext } from '../engine/context';
import { requirePlayer } from '../engine/events';
import { nextRandom } from '../rng';
import { canFitItems } from './inventory';
import { grantSkillXp } from './skills';
import { getStat, getStatMax } from './stats';
import { checkActionBlockedByStatus } from './status';

const MAX_OFFLINE_RNG_ROLLS = 200;

/**
 * 查找指定 ID 的挂机锻炼活动定义。
 */
export function findIdleActivityDef(
  bundle: WorldBundle,
  activityId: Id,
): IdleActivityDef | undefined {
  return bundle.manifest.idleActivities?.find((a) => a.id === activityId);
}

function resolveIdleTargetSkillId(
  bundle: WorldBundle,
  player: ReturnType<typeof requirePlayer>,
  reward: NonNullable<IdleActivityDef['rewards']['skillXp']>,
): Id | undefined {
  const skillDefs = bundle.skills ?? {};
  if (reward.skillId && Object.hasOwn(player.skills, reward.skillId)) {
    return reward.skillId;
  }
  if (reward.slot) {
    const equippedId = player.equippedSkills[reward.slot];
    if (equippedId && Object.hasOwn(player.skills, equippedId)) {
      return equippedId;
    }
    const fallbackMatch = Object.keys(player.skills).find(
      (sid) => skillDefs[sid]?.slot === reward.slot,
    );
    if (fallbackMatch) {
      return fallbackMatch;
    }
  }
  return undefined;
}

/**
 * 校验并开启指定挂机锻炼活动；若已在其他挂机中会先自动结算收功。
 */
export function startIdleActivity(
  ctx: EffectContext,
  activityId: Id,
): string | undefined {
  const player = requirePlayer(ctx.state, ctx.playerId);
  if (player.afterlife?.active) {
    return '你此刻身处往生境，无法开始挂机锻炼。';
  }
  if (player.combat && player.combat.outcome === 'ongoing') {
    return '正在激战中，请先结束较量再开启挂机。';
  }

  const def = findIdleActivityDef(ctx.bundle, activityId);
  if (!def) {
    return `未知挂机项目：${activityId}`;
  }

  if (
    def.allowedRooms &&
    def.allowedRooms.length > 0 &&
    !def.allowedRooms.includes(player.room)
  ) {
    const recName = def.recommendedRoom
      ? (ctx.bundle.rooms[def.recommendedRoom]?.name ?? def.recommendedRoom)
      : def.allowedRooms
          .map((rid) => ctx.bundle.rooms[rid]?.name ?? rid)
          .join('、');
    return `「${def.name}」须前往「${recName}」方可进行。`;
  }

  if (!def.allowWhileWeakened) {
    const statusBlock = checkActionBlockedByStatus(
      ctx.bundle,
      player,
      'idle_train',
    );
    if (statusBlock) {
      return statusBlock;
    }
  }

  if (def.requires && def.requires.length > 0) {
    for (const cond of def.requires) {
      if (!ctx.check(cond)) {
        return def.requirementHint
          ? `未满足挂机条件：${def.requirementHint}`
          : `尚未达成「${def.name}」的开启条件。`;
      }
    }
  }

  if (player.activeIdle) {
    if (player.activeIdle.activityId === def.id) {
      return `当前已在进行「${def.name}」挂机。`;
    }
    stopIdleActivity(ctx, 'switch');
  }

  ctx.emit({
    type: 'idleStarted',
    playerId: ctx.playerId,
    activityId: def.id,
    tick: ctx.state.world.tick,
  });

  ctx.emit({
    type: 'log',
    playerId: ctx.playerId,
    text: `你开始挂机「${def.name}」（每 ${def.cycleTicks} 秒结算一次：${def.rewardSummary}）。行囊可随时查看进度或一键收功。`,
    style: 'important',
  });
  return undefined;
}

/**
 * 按当前 world.tick 结算指定玩家已累积的挂机周期收益（纯确定性，无定时副作用）。
 */
export function settleIdleCycles(
  ctx: EffectContext,
  opts?: { suppressPeriodLog?: boolean },
): { settledCycles: number } {
  const player = requirePlayer(ctx.state, ctx.playerId);
  const idle = player.activeIdle;
  if (!idle) {
    return { settledCycles: 0 };
  }
  const def = findIdleActivityDef(ctx.bundle, idle.activityId);
  if (!def) {
    ctx.emit({
      type: 'idleStopped',
      playerId: ctx.playerId,
      activityId: idle.activityId,
    });
    return { settledCycles: 0 };
  }

  const cycleTicks = Math.max(1, Math.floor(def.cycleTicks));
  const nowTick = ctx.state.world.tick;
  const elapsed = Math.max(0, nowTick - idle.lastSettledTick);
  const cycles = Math.floor(elapsed / cycleTicks);
  if (cycles <= 0) {
    return { settledCycles: 0 };
  }

  const addedTicks = cycles * cycleTicks;
  const settledTick = idle.lastSettledTick + addedTicks;
  const statsDelta: Record<Id, number> = {};
  let skillXpDelta = 0;
  const itemsDelta: Record<Id, number> = {};
  let bagFullWarned = false;

  if (def.rewards.stats) {
    for (const [statId, perCycle] of Object.entries(def.rewards.stats)) {
      const statDef = ctx.bundle.manifest.stats.find((s) => s.id === statId);
      if (!statDef || statDef.kind === 'derived') {
        continue;
      }
      const totalGain = perCycle * cycles;
      if (totalGain === 0) {
        continue;
      }
      const latestPlayer = requirePlayer(ctx.state, ctx.playerId);
      if (statDef.kind === 'resource') {
        const cur = getStat(ctx.bundle, latestPlayer, statId);
        const max = getStatMax(ctx.bundle, latestPlayer, statId);
        const nextVal = Math.max(0, Math.min(max, cur + totalGain));
        const actual = Math.round((nextVal - cur) * 100) / 100;
        if (nextVal !== cur) {
          ctx.emit({
            type: 'statSet',
            playerId: ctx.playerId,
            stat: statId,
            value: nextVal,
          });
        }
        if (actual > 0) {
          statsDelta[statId] = (statsDelta[statId] ?? 0) + actual;
        }
      } else {
        const curRaw = Object.hasOwn(latestPlayer.stats, statId)
          ? (latestPlayer.stats[statId] ?? statDef.default ?? 0)
          : (statDef.default ?? 0);
        const nextVal = curRaw + totalGain;
        ctx.emit({
          type: 'statSet',
          playerId: ctx.playerId,
          stat: statId,
          value: nextVal,
        });
        statsDelta[statId] = (statsDelta[statId] ?? 0) + totalGain;
      }
    }
  }

  if (def.rewards.skillXp && def.rewards.skillXp.amount > 0) {
    const latestPlayer = requirePlayer(ctx.state, ctx.playerId);
    const targetSkillId = resolveIdleTargetSkillId(
      ctx.bundle,
      latestPlayer,
      def.rewards.skillXp,
    );
    if (targetSkillId) {
      const xpGain = Math.max(1, Math.floor(def.rewards.skillXp.amount * cycles));
      grantSkillXp(ctx.bundle, latestPlayer, targetSkillId, xpGain, ctx.emit);
      skillXpDelta += xpGain;
    }
  }

  if (def.rewards.dropTable && def.rewards.dropTable.length > 0) {
    const rollCount = Math.min(cycles, MAX_OFFLINE_RNG_ROLLS);
    const scale = cycles / rollCount;
    for (const drop of def.rewards.dropTable) {
      if (!Object.hasOwn(ctx.bundle.items, drop.item)) {
        continue;
      }
      let hits = 0;
      for (let i = 0; i < rollCount; i += 1) {
        if (nextRandom(ctx.rng) < drop.chance) {
          hits += drop.count ?? 1;
        }
      }
      const totalCount =
        rollCount === cycles ? hits : Math.round(hits * scale);
      if (totalCount <= 0) {
        continue;
      }
      const latestPlayer = requirePlayer(ctx.state, ctx.playerId);
      const fit = canFitItems(ctx.bundle, latestPlayer, drop.item, totalCount);
      if (!fit.ok) {
        bagFullWarned = true;
        continue;
      }
      ctx.emit({
        type: 'itemAdded',
        playerId: ctx.playerId,
        item: drop.item,
        count: totalCount,
      });
      itemsDelta[drop.item] = (itemsDelta[drop.item] ?? 0) + totalCount;
    }
  }

  const prevTotalCycles = idle.totalCycles;
  ctx.emit({
    type: 'idleTicked',
    playerId: ctx.playerId,
    activityId: def.id,
    settledTick,
    addedCycles: cycles,
    addedTicks,
    statsDelta,
    skillXpDelta,
    itemsDelta,
  });

  const statNameMap = new Map(ctx.bundle.manifest.stats.map((s) => [s.id, s.name]));
  const parts: string[] = [];
  for (const [sid, val] of Object.entries(statsDelta)) {
    if (val > 0) {
      parts.push(`${statNameMap.get(sid) ?? sid} +${Math.round(val)}`);
    }
  }
  if (skillXpDelta > 0) {
    parts.push(`技艺熟练 +${skillXpDelta}`);
  }
  for (const [iid, cnt] of Object.entries(itemsDelta)) {
    const itemName = ctx.bundle.items[iid]?.name ?? iid;
    parts.push(`${itemName} ×${cnt}`);
  }

  const shouldLogSummary =
    !opts?.suppressPeriodLog &&
    (cycles >= 3 ||
      Math.floor((prevTotalCycles + cycles) / 5) >
        Math.floor(prevTotalCycles / 5) ||
      Object.keys(itemsDelta).length > 0);

  if (shouldLogSummary && parts.length > 0) {
    ctx.emit({
      type: 'log',
      playerId: ctx.playerId,
      text: `挂机「${def.name}」结算 ${cycles} 轮：${parts.join('、')}。`,
      style: cycles >= 3 ? 'important' : 'system',
    });
  }
  if (bagFullWarned) {
    ctx.emit({
      type: 'log',
      playerId: ctx.playerId,
      text: `挂机「${def.name}」产出未能全部放入行囊，请留意清理包裹空位。`,
      style: 'system',
    });
  }

  return { settledCycles: cycles };
}

/**
 * 停止当前挂机活动并完成最终结算播报。
 */
export function stopIdleActivity(
  ctx: EffectContext,
  reason: 'manual' | 'move' | 'combat' | 'dungeon' | 'switch' | 'afterlife' = 'manual',
): boolean {
  const player = requirePlayer(ctx.state, ctx.playerId);
  const idle = player.activeIdle;
  if (!idle) {
    return false;
  }

  settleIdleCycles(ctx, { suppressPeriodLog: true });
  const latest = requirePlayer(ctx.state, ctx.playerId).activeIdle;
  if (!latest) {
    return false;
  }

  const def = findIdleActivityDef(ctx.bundle, latest.activityId);
  const statNameMap = new Map(ctx.bundle.manifest.stats.map((s) => [s.id, s.name]));
  const parts: string[] = [];
  for (const [sid, val] of Object.entries(latest.accumulatedStats)) {
    if (val > 0) {
      parts.push(`${statNameMap.get(sid) ?? sid} +${Math.round(val)}`);
    }
  }
  if (latest.accumulatedSkillXp > 0) {
    parts.push(`技艺熟练 +${latest.accumulatedSkillXp}`);
  }
  for (const [iid, cnt] of Object.entries(latest.accumulatedItems)) {
    const itemName = ctx.bundle.items[iid]?.name ?? iid;
    parts.push(`${itemName} ×${cnt}`);
  }

  ctx.emit({
    type: 'idleStopped',
    playerId: ctx.playerId,
    activityId: latest.activityId,
  });

  const reasonPrefix =
    reason === 'move'
      ? '起身移步，结束'
      : reason === 'combat'
        ? '准备接招，收束'
        : reason === 'dungeon'
          ? '切换秘境前收束'
          : reason === 'switch'
            ? '切换项目，结算'
            : reason === 'afterlife'
              ? '魂离阳身，终止'
              : '收功停止';

  const summaryText =
    parts.length > 0
      ? `累计 ${latest.totalCycles} 轮，收获：${parts.join('、')}`
      : `历时 ${Math.max(0, ctx.state.world.tick - latest.startedAtTick)} 秒（累计 ${latest.totalCycles} 轮）`;

  ctx.emit({
    type: 'log',
    playerId: ctx.playerId,
    text: `已${reasonPrefix}「${def?.name ?? latest.activityId}」：${summaryText}。`,
    style: parts.length > 0 ? 'important' : 'system',
  });
  return true;
}

/**
 * 对所有正在挂机的玩家推进结算（在全局 tick 指令中调用）。
 */
export function processAllPlayersIdleTick(ctx: EffectContext): void {
  for (const [pid, player] of Object.entries(ctx.state.players)) {
    if (player?.activeIdle) {
      settleIdleCycles({ ...ctx, playerId: pid });
    }
  }
}
