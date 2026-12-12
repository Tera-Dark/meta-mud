import type { CommandContext } from '../engine/context';
import { findPlayer } from '../engine/events';
import type { PlayerState } from '../state/types';

/**
 * 校验指令上下文中的玩家是否存在；缺失时返回中文拒绝信息。
 */
export function requireCommandPlayer(ctx: CommandContext): PlayerState | string {
  const player = findPlayer(ctx.state, ctx.playerId);
  if (!player) {
    return `玩家不存在：${ctx.playerId}`;
  }
  return player;
}

/**
 * 判断参数是否为正整数。
 */
export function isPositiveInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

/**
 * 解析可选数量参数：缺省取全部，非法数值返回拒绝信息，超量按可用上限截断。
 */
export function resolveItemCount(
  rawCount: unknown,
  available: number,
): number | string {
  if (rawCount === undefined) {
    return available;
  }
  if (!isPositiveInt(rawCount)) {
    return '数量无效。';
  }
  return Math.min(available, rawCount);
}

/**
 * 按“数量为 1 时省略 ×1”规则格式化物品名称。
 */
export function formatCountedName(name: string, count: number): string {
  return count === 1 ? name : `${name}×${count}`;
}
