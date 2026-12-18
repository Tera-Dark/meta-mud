import type { Command } from '../commands/types';
import type { EvalContext } from './context';
import { requirePlayer } from './events';
import { readFlag } from '../rules/exprScope';
import type { GameState } from '../state/types';
import { countItem } from '../systems/inventory';
import { getRealmIndex } from '../systems/progression';
import { getStat } from '../systems/stats';

const PVP_ALLOWED_COMMANDS = new Set<string>([
  'pvpAction',
  'closePvp',
  'say',
  'worldChat',
  'whisper',
  'look',
  'examine',
  'tick',
]);

const AFTERLIFE_GUARDED_COMMANDS = new Set<string>([
  'challengePlayer',
  'acceptChallenge',
  'pvpAction',
]);

/**
 * 统一状态指令拦截矩阵（CmdSet）：基于玩家当前所处状态拦截互斥指令，避免分散重复校验。
 */
export function checkCommandStateGuard(
  cmd: Command,
  state: GameState,
  playerId: string,
): string | undefined {
  if (!playerId || !Object.hasOwn(state.players, playerId)) {
    return undefined;
  }
  if (cmd.type.startsWith('debug.')) {
    return undefined;
  }

  const player = state.players[playerId]!;

  if (player.afterlife?.active && AFTERLIFE_GUARDED_COMMANDS.has(cmd.type)) {
    return '你正身处往生境，请先完成轮回或还魂抉择。';
  }

  if (player.activePvpBattleId) {
    const battle = state.pvpBattles?.[player.activePvpBattleId];
    if (
      battle &&
      battle.status === 'active' &&
      !PVP_ALLOWED_COMMANDS.has(cmd.type)
    ) {
      return '你正在与其他侠客比武切磋中，请先分出胜负或退场。';
    }
  }

  return undefined;
}

function evalAccessAtom(atom: string, ctx: EvalContext): boolean {
  const player = requirePlayer(ctx.state, ctx.playerId);
  const expr = atom.trim();
  if (expr.length === 0) {
    return true;
  }

  if (expr.startsWith('!flag:')) {
    const key = expr.slice('!flag:'.length).trim();
    return !readFlag(ctx.bundle, ctx.state, ctx.playerId, key);
  }
  if (expr.startsWith('flag:')) {
    const key = expr.slice('flag:'.length).trim();
    return Boolean(readFlag(ctx.bundle, ctx.state, ctx.playerId, key));
  }
  if (expr.startsWith('hasItem:')) {
    const itemId = expr.slice('hasItem:'.length).trim();
    return countItem(player.inventory, itemId) > 0;
  }
  if (expr.startsWith('!hasStatus:')) {
    const statusId = expr.slice('!hasStatus:'.length).trim();
    return !player.statuses || !Object.hasOwn(player.statuses, statusId);
  }
  if (expr.startsWith('hasStatus:')) {
    const statusId = expr.slice('hasStatus:'.length).trim();
    return Boolean(player.statuses && Object.hasOwn(player.statuses, statusId));
  }
  if (expr.startsWith('realm>=')) {
    const target = Number(expr.slice('realm>='.length).trim());
    if (!Number.isFinite(target)) {
      return false;
    }
    return getRealmIndex(ctx.bundle, player.realmId) >= target;
  }
  if (expr.startsWith('stat:')) {
    const body = expr.slice('stat:'.length);
    const sepIdx = body.indexOf('>=');
    if (sepIdx > 0) {
      const statId = body.slice(0, sepIdx).trim();
      const target = Number(body.slice(sepIdx + 2).trim());
      if (statId && Number.isFinite(target)) {
        return getStat(ctx.bundle, player, statId) >= target;
      }
    }
  }
  return false;
}

/**
 * 声明式权限锁表达式求值（支持 `or` 与 `and` 组合原子条件）。
 */
export function evaluateAccessLock(lockExpr: string, ctx: EvalContext): boolean {
  const orGroups = lockExpr.split(/\s+or\s+/i);
  return orGroups.some((group) => {
    const andAtoms = group.split(/\s+and\s+/i);
    return andAtoms.every((atom) => evalAccessAtom(atom, ctx));
  });
}
