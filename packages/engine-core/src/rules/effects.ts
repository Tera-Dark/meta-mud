import type {
  Condition,
  Effect,
  FlagValue,
  Id,
  StatDef,
  WorldBundle,
} from '../content/types';
import type { EffectHandler } from '../engine/context';
import { requirePlayer } from '../engine/events';
import type { LogStyle } from '../state/types';
import { countItem } from '../systems/inventory';
import { getStat, getStatMax } from '../systems/stats';
import { isGlobalFlag } from './exprScope';

function requireMutableStatDef(bundle: WorldBundle, statId: Id): StatDef {
  const def = bundle.manifest.stats.find((s) => s.id === statId);
  if (!def) {
    throw new Error(`未知属性：${statId}`);
  }
  if (def.kind === 'derived') {
    throw new Error(`派生属性 "${statId}" 不可直接修改`);
  }
  return def;
}

export const builtinEffects: Record<string, EffectHandler> = {
  text(params, ctx) {
    if (typeof params.text !== 'string') {
      throw new Error('效果 text 缺少 text 字符串');
    }
    const style = (params.style as LogStyle | undefined) ?? 'normal';
    ctx.emit({
      type: 'log',
      playerId: ctx.playerId,
      text: params.text,
      style,
    });
  },

  setFlag(params, ctx) {
    if (typeof params.flag !== 'string') {
      throw new Error('效果 setFlag 缺少 flag 字段');
    }
    const value =
      params.value === undefined ? true : (params.value as FlagValue);
    if (isGlobalFlag(ctx.bundle, params.flag)) {
      ctx.emit({
        type: 'flagSet',
        scope: 'world',
        flag: params.flag,
        value,
      });
      return;
    }
    ctx.emit({
      type: 'flagSet',
      scope: 'player',
      playerId: ctx.playerId,
      flag: params.flag,
      value,
    });
  },

  giveItem(params, ctx) {
    if (typeof params.item !== 'string') {
      throw new Error('效果 giveItem 缺少 item 字段');
    }
    const count = Math.floor(
      typeof params.count === 'number' ? params.count : 1,
    );
    if (!Number.isFinite(count) || count <= 0) {
      return;
    }
    ctx.emit({
      type: 'itemAdded',
      playerId: ctx.playerId,
      item: params.item,
      count,
    });
  },

  takeItem(params, ctx) {
    if (typeof params.item !== 'string') {
      throw new Error('效果 takeItem 缺少 item 字段');
    }
    const requested = Math.floor(
      typeof params.count === 'number' ? params.count : 1,
    );
    if (!Number.isFinite(requested) || requested <= 0) {
      return;
    }
    const player = requirePlayer(ctx.state, ctx.playerId);
    const owned = countItem(player.inventory, params.item);
    const actual = Math.min(owned, requested);
    if (actual > 0) {
      ctx.emit({
        type: 'itemRemoved',
        playerId: ctx.playerId,
        item: params.item,
        count: actual,
      });
    }
  },

  addStat(params, ctx) {
    if (typeof params.stat !== 'string' || typeof params.amount !== 'number') {
      throw new Error('效果 addStat 参数无效');
    }
    const statDef = requireMutableStatDef(ctx.bundle, params.stat);
    const player = requirePlayer(ctx.state, ctx.playerId);

    let next: number;
    if (statDef.kind === 'resource') {
      const current = getStat(ctx.bundle, player, params.stat);
      const max = getStatMax(ctx.bundle, player, params.stat);
      next = Math.max(0, Math.min(max, current + params.amount));
    } else {
      const currentRaw = Object.hasOwn(player.stats, params.stat)
        ? (player.stats[params.stat] ?? statDef.default ?? 0)
        : (statDef.default ?? 0);
      next = currentRaw + params.amount;
    }

    ctx.emit({
      type: 'statSet',
      playerId: ctx.playerId,
      stat: params.stat,
      value: next,
    });
  },

  setStat(params, ctx) {
    if (typeof params.stat !== 'string' || typeof params.value !== 'number') {
      throw new Error('效果 setStat 参数无效');
    }
    requireMutableStatDef(ctx.bundle, params.stat);
    ctx.emit({
      type: 'statSet',
      playerId: ctx.playerId,
      stat: params.stat,
      value: params.value,
    });
  },

  moveTo(params, ctx) {
    if (typeof params.room !== 'string') {
      throw new Error('效果 moveTo 缺少 room 字段');
    }
    if (!Object.hasOwn(ctx.bundle.rooms, params.room)) {
      throw new Error(`未知房间：${params.room}`);
    }
    const player = requirePlayer(ctx.state, ctx.playerId);
    const from = player.room;
    ctx.emit({
      type: 'playerMoved',
      playerId: ctx.playerId,
      from,
      to: params.room,
    });
    if (!Object.hasOwn(player.visitedRooms, params.room)) {
      ctx.emit({
        type: 'roomVisited',
        playerId: ctx.playerId,
        room: params.room,
      });
    }
  },

  if(params, ctx) {
    if (
      !params.cond ||
      typeof params.cond !== 'object' ||
      !Array.isArray(params.then)
    ) {
      throw new Error('效果 if 参数无效');
    }
    if (ctx.check(params.cond as Condition)) {
      ctx.run(params.then as Effect[]);
    } else if (Array.isArray(params.else)) {
      ctx.run(params.else as Effect[]);
    }
  },
};
