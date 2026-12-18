import type { Condition, FlagValue } from '../content/types';
import type { ConditionHandler, EvalContext } from '../engine/context';
import { getPropStateValue, requirePlayer } from '../engine/events';
import { nextRandom } from '../rng';
import { countItem } from '../systems/inventory';
import { getStat } from '../systems/stats';
import { getGameTime } from '../systems/time';
import { evalScopedExpr, readFlag } from './exprScope';
import { getRealmIndex } from '../systems/progression';

function lookupConditionHandler(
  registry: ReadonlyMap<string, ConditionHandler> | Record<string, ConditionHandler>,
  type: string,
): ConditionHandler | undefined {
  if (registry instanceof Map) {
    return (registry as ReadonlyMap<string, ConditionHandler>).get(type);
  }
  const record = registry as Record<string, ConditionHandler>;
  return Object.hasOwn(record, type) ? record[type] : undefined;
}

/**
 * 基于条件注册表构造递归条件求值函数。
 */
export function createConditionChecker(
  registry: ReadonlyMap<string, ConditionHandler> | Record<string, ConditionHandler>,
  evalCtx: EvalContext,
): (c: Condition) => boolean {
  const condCtx: EvalContext & { check(c: Condition): boolean } = {
    ...evalCtx,
    check: (c) => check(c),
  };
  const check = (c: Condition): boolean => {
    const handler = lookupConditionHandler(registry, c.type);
    if (!handler) {
      throw new Error(`未知条件类型：${c.type}`);
    }
    return handler(c, condCtx);
  };
  return check;
}

export const builtinConditions: Record<string, ConditionHandler> = {
  all(params, ctx) {
    if (!Array.isArray(params.conds)) {
      throw new Error('条件 all 缺少 conds 数组');
    }
    return (params.conds as Condition[]).every((cond) => ctx.check(cond));
  },

  any(params, ctx) {
    if (!Array.isArray(params.conds)) {
      throw new Error('条件 any 缺少 conds 数组');
    }
    return (params.conds as Condition[]).some((cond) => ctx.check(cond));
  },

  not(params, ctx) {
    if (!params.cond || typeof params.cond !== 'object') {
      throw new Error('条件 not 缺少 cond');
    }
    return !ctx.check(params.cond as Condition);
  },

  flag(params, ctx) {
    if (typeof params.flag !== 'string') {
      throw new Error('条件 flag 缺少 flag 字段');
    }
    const val = readFlag(ctx.bundle, ctx.state, ctx.playerId, params.flag);
    if (params.equals !== undefined) {
      return val === (params.equals as FlagValue);
    }
    return Boolean(val);
  },

  hasItem(params, ctx) {
    if (typeof params.item !== 'string') {
      throw new Error('条件 hasItem 缺少 item 字段');
    }
    const required = typeof params.count === 'number' ? params.count : 1;
    const player = requirePlayer(ctx.state, ctx.playerId);
    return countItem(player.inventory, params.item) >= required;
  },

  stat(params, ctx) {
    if (typeof params.stat !== 'string') {
      throw new Error('条件 stat 缺少 stat 字段');
    }
    const player = requirePlayer(ctx.state, ctx.playerId);
    const value = getStat(ctx.bundle, player, params.stat);
    if (typeof params.eq === 'number' && value !== params.eq) {
      return false;
    }
    if (typeof params.gte === 'number' && value < params.gte) {
      return false;
    }
    if (typeof params.lte === 'number' && value > params.lte) {
      return false;
    }
    return true;
  },

  hour(params, ctx) {
    if (!Array.isArray(params.hours)) {
      throw new Error('条件 hour 缺少 hours 数组');
    }
    const { hourIndex } = getGameTime(ctx.bundle, ctx.state.world.tick);
    return (params.hours as number[]).includes(hourIndex);
  },

  chance(params, ctx) {
    if (typeof params.p !== 'number') {
      throw new Error('条件 chance 缺少 p 数值');
    }
    return nextRandom(ctx.rng) < params.p;
  },

  expr(params, ctx) {
    if (typeof params.expr !== 'string') {
      throw new Error('条件 expr 缺少 expr 字符串');
    }
    return Boolean(evalScopedExpr(params.expr, ctx));
  },

  inRoom(params, ctx) {
    if (typeof params.room !== 'string') {
      throw new Error('条件 inRoom 缺少 room 字段');
    }
    const player = requirePlayer(ctx.state, ctx.playerId);
    return player.room === params.room;
  },

  hasClue(params, ctx) {
    if (typeof params.clue !== 'string') {
      throw new Error('条件 hasClue 缺少 clue 字段');
    }
    const player = requirePlayer(ctx.state, ctx.playerId);
    return Object.hasOwn(player.clues, params.clue);
  },

  questStatus(params, ctx) {
    if (typeof params.quest !== 'string' || typeof params.status !== 'string') {
      throw new Error('条件 questStatus 缺少 quest 或 status 字段');
    }
    const player = requirePlayer(ctx.state, ctx.playerId);
    const record = Object.hasOwn(player.quests, params.quest)
      ? player.quests[params.quest]
      : undefined;
    const actualStatus = record ? record.status : 'not_started';
    if (actualStatus !== params.status) {
      return false;
    }
    if (params.stage !== undefined) {
      return record?.stageId === params.stage;
    }
    return true;
  },

  propState(params, ctx) {
    if (typeof params.prop !== 'string' || typeof params.key !== 'string') {
      throw new Error('条件 propState 缺少 prop 或 key 字段');
    }
    const val = getPropStateValue(
      ctx.state,
      params.prop,
      params.key,
      ctx.playerId,
    );
    if (params.equals !== undefined) {
      return val === (params.equals as FlagValue);
    }
    return Boolean(val);
  },

  npcAffinity(params, ctx) {
    if (typeof params.npc !== 'string') {
      throw new Error('条件 npcAffinity 缺少 npc 字段');
    }
    const player = requirePlayer(ctx.state, ctx.playerId);
    const val = Object.hasOwn(player.npcAffinity, params.npc)
      ? (player.npcAffinity[params.npc] ?? 0)
      : 0;
    if (typeof params.gte === 'number' && val < params.gte) {
      return false;
    }
    if (typeof params.lte === 'number' && val > params.lte) {
      return false;
    }
    return true;
  },

  hasSkill(params, ctx) {
    if (typeof params.skill !== 'string') {
      throw new Error('条件 hasSkill 缺少 skill 字段');
    }
    const player = requirePlayer(ctx.state, ctx.playerId);
    const rec = Object.hasOwn(player.skills, params.skill)
      ? player.skills[params.skill]
      : undefined;
    if (!rec) {
      return false;
    }
    if (typeof params.minLevel === 'number') {
      return rec.level >= params.minLevel;
    }
    return true;
  },

  realmAtLeast(params, ctx) {
    if (typeof params.realm !== 'string') {
      throw new Error('条件 realmAtLeast 缺少 realm 字段');
    }
    const realms = ctx.bundle.manifest.progression?.realms;
    if (!realms || realms.length === 0) {
      return false;
    }
    const targetIdx = realms.findIndex((r) => r.id === params.realm);
    if (targetIdx < 0) {
      return false;
    }
    const player = requirePlayer(ctx.state, ctx.playerId);
    return getRealmIndex(ctx.bundle, player.realmId) >= targetIdx;
  },

  hasAppearance(params, ctx) {
    if (typeof params.appearance !== 'string') {
      throw new Error('条件 hasAppearance 缺少 appearance 字段');
    }
    const player = requirePlayer(ctx.state, ctx.playerId);
    const def = ctx.bundle.manifest.appearances?.find(
      (a) => a.id === params.appearance,
    );
    if (!def) {
      return false;
    }
    if (def.category === 'default') {
      return true;
    }
    return Boolean(player.unlockedAppearances?.includes(def.id));
  },

  afterlife(params, ctx) {
    const player = requirePlayer(ctx.state, ctx.playerId);
    const deaths = player.profile?.deathCount ?? 0;
    const reincarnations = player.profile?.reincarnationCount ?? 1;
    if (typeof params.minDeaths === 'number' && deaths < params.minDeaths) {
      return false;
    }
    if (
      typeof params.minReincarnations === 'number' &&
      reincarnations < params.minReincarnations
    ) {
      return false;
    }
    return true;
  },

  hasStatus(params, ctx) {
    if (typeof params.status !== 'string') {
      throw new Error('条件 hasStatus 缺少 status 字段');
    }
    const player = requirePlayer(ctx.state, ctx.playerId);
    const rec =
      player.statuses && Object.hasOwn(player.statuses, params.status)
        ? player.statuses[params.status]
        : undefined;
    if (!rec) {
      return false;
    }
    return rec.expiresAtTick > ctx.state.world.tick;
  },

  hasEquipped(params, ctx) {
    const player = requirePlayer(ctx.state, ctx.playerId);
    if (typeof params.slot === 'string' && params.slot.length > 0) {
      const eq = Object.hasOwn(player.equipment, params.slot)
        ? player.equipment[params.slot]
        : null;
      if (typeof params.item === 'string' && params.item.length > 0) {
        return eq === params.item;
      }
      return Boolean(eq);
    }
    if (typeof params.item === 'string' && params.item.length > 0) {
      return Object.values(player.equipment).includes(params.item);
    }
    throw new Error('条件 hasEquipped 缺少 item 或 slot 字段');
  },

  dungeonCleared(params, ctx) {
    if (typeof params.dungeon !== 'string') {
      throw new Error('条件 dungeonCleared 缺少 dungeon 字段');
    }
    const player = requirePlayer(ctx.state, ctx.playerId);
    const minClears =
      typeof params.minClears === 'number' && Number.isFinite(params.minClears)
        ? Math.max(1, Math.floor(params.minClears))
        : 1;
    const count = player.dungeonRecords?.[params.dungeon]?.clearCount ?? 0;
    return count >= minClears;
  },
};
