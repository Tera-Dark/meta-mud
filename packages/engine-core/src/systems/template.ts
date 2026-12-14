import type { Condition, FlagValue, Id, RoomDef, WorldBundle } from '../content/types';
import type { GameState } from '../state/types';
import { getStat } from '../systems/stats';
import { getGameTime } from '../systems/time';
import { readFlag } from '../rules/exprScope';

function resolvePlaceholder(
  token: string,
  ctx: { bundle: WorldBundle; state: GameState; playerId: Id },
): string | undefined {
  const player = Object.hasOwn(ctx.state.players, ctx.playerId)
    ? ctx.state.players[ctx.playerId]
    : undefined;

  if (token === 'player.name') {
    return player ? player.name : undefined;
  }
  if (token === 'time.day') {
    return String(getGameTime(ctx.bundle, ctx.state.world.tick).day);
  }
  if (token === 'time.hourName') {
    return getGameTime(ctx.bundle, ctx.state.world.tick).hourName;
  }
  if (token.startsWith('stat.')) {
    if (!player) {
      return undefined;
    }
    const statId = token.slice(5);
    const exists = ctx.bundle.manifest.stats.some((s) => s.id === statId);
    if (!exists) {
      return undefined;
    }
    const val = getStat(ctx.bundle, player, statId);
    return Number.isInteger(val) ? String(val) : String(Number(val.toFixed(2)));
  }
  if (token.startsWith('flag.')) {
    const flagId = token.slice(5);
    const val: FlagValue | undefined = readFlag(
      ctx.bundle,
      ctx.state,
      ctx.playerId,
      flagId,
    );
    if (val === undefined) {
      return '';
    }
    if (typeof val === 'boolean') {
      return val ? '是' : '否';
    }
    return String(val);
  }
  return undefined;
}

/**
 * 安全渲染文本模板，支持 `{player.name}`、`{stat.<id>}`、`{time.day}`、`{time.hourName}`、`{flag.<id>}`；
 * 未知占位符保留原样。
 */
export function renderTemplate(
  text: string,
  ctx: { bundle: WorldBundle; state: GameState; playerId: Id },
): string {
  return text.replace(/\{([^{}]+)\}/g, (full, rawToken: string) => {
    const resolved = resolvePlaceholder(rawToken.trim(), ctx);
    return resolved !== undefined ? resolved : full;
  });
}

/**
 * 根据房间条件描写列表与当前状态选出最合适的房间描述并套用模板渲染。
 */
export function resolveRoomDescription(
  room: RoomDef,
  check: (c: Condition) => boolean,
  ctx: { bundle: WorldBundle; state: GameState; playerId: Id },
): string {
  let raw = room.description;
  if (room.descriptions && room.descriptions.length > 0) {
    for (const entry of room.descriptions) {
      if (!entry.when || check(entry.when)) {
        raw = entry.text;
        break;
      }
    }
  }
  return renderTemplate(raw, ctx);
}
