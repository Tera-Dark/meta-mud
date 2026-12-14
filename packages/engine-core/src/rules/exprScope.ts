import type { FlagValue, Id, WorldBundle } from '../content/types';
import type { EvalContext } from '../engine/context';
import { requirePlayer } from '../engine/events';
import { type CompiledExpr, compileExpr, evalExpr } from '../expr';
import type { GameState } from '../state/types';
import { getStat } from '../systems/stats';
import { getGameTime } from '../systems/time';

const MAX_COMPILED_CACHE = 2048;
const compiledExprCache = new Map<string, CompiledExpr>();

function getCompiledRuleExpr(src: string): CompiledExpr {
  let compiled = compiledExprCache.get(src);
  if (!compiled) {
    if (compiledExprCache.size >= MAX_COMPILED_CACHE) {
      compiledExprCache.clear();
    }
    compiled = compileExpr(src);
    compiledExprCache.set(src, compiled);
  }
  return compiled;
}

/**
 * 判断标记是否属于世界全局作用域（声明在 `manifest.globalFlags` 中）。
 */
export function isGlobalFlag(bundle: WorldBundle, flag: Id): boolean {
  return bundle.manifest.globalFlags.includes(flag);
}

/**
 * 按标记作用域读取世界或当前玩家的标记值。
 */
export function readFlag(
  bundle: WorldBundle,
  state: GameState,
  playerId: Id,
  flag: Id,
): FlagValue | undefined {
  if (isGlobalFlag(bundle, flag)) {
    return Object.hasOwn(state.world.flags, flag)
      ? state.world.flags[flag]
      : undefined;
  }
  const player = requirePlayer(state, playerId);
  return Object.hasOwn(player.flags, flag) ? player.flags[flag] : undefined;
}

/**
 * 将标记值按规则表达式约定转为数值：`true`→1、`false`/未设→0、字符串→1、数字保持原值。
 */
export function flagToNumber(value: FlagValue | undefined): number {
  if (value === undefined || value === false) {
    return 0;
  }
  if (value === true || typeof value === 'string') {
    return 1;
  }
  return value === 0 ? 0 : value;
}

function hasStatDef(bundle: WorldBundle, statId: Id): boolean {
  return bundle.manifest.stats.some((stat) => stat.id === statId);
}

/**
 * 构造规则表达式的变量解析器，支持裸属性名、`player.<属性>`、`flag.<名>`、`time.hour`、`time.day`。
 */
export function createExprResolver(
  ctx: EvalContext,
): (path: string) => number | undefined {
  const getPlayer = () => requirePlayer(ctx.state, ctx.playerId);

  return (path: string): number | undefined => {
    if (path === 'time.hour') {
      return getGameTime(ctx.bundle, ctx.state.world.tick).hourIndex;
    }
    if (path === 'time.day') {
      return getGameTime(ctx.bundle, ctx.state.world.tick).day;
    }
    if (path.startsWith('flag.')) {
      const flagName = path.slice(5);
      return flagToNumber(
        readFlag(ctx.bundle, ctx.state, ctx.playerId, flagName),
      );
    }
    if (path.startsWith('player.')) {
      const statId = path.slice(7);
      return hasStatDef(ctx.bundle, statId)
        ? getStat(ctx.bundle, getPlayer(), statId)
        : undefined;
    }
    if (!path.includes('.')) {
      return hasStatDef(ctx.bundle, path)
        ? getStat(ctx.bundle, getPlayer(), path)
        : undefined;
    }
    return undefined;
  };
}

/**
 * 在规则作用域内编译（带缓存）并求值表达式。
 */
export function evalScopedExpr(src: string, ctx: EvalContext): number {
  const compiled = getCompiledRuleExpr(src);
  return evalExpr(compiled, createExprResolver(ctx));
}
