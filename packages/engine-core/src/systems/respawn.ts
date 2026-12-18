import type { EffectContext } from '../engine/context';
import { getRoomStacks } from '../engine/events';

export const DEFAULT_PUBLIC_RESPAWN_TICKS = 120;

/**
 * 定时补充公共主世界房间（非独立副本区域）地面上缺失的初始物品，避免多人拾取后长期空置。
 */
export function respawnPublicRoomItems(
  ctx: EffectContext,
  intervalTicks = DEFAULT_PUBLIC_RESPAWN_TICKS,
): number {
  const safeInterval = Math.max(1, Math.floor(intervalTicks));
  if (ctx.state.world.tick <= 0 || ctx.state.world.tick % safeInterval !== 0) {
    return 0;
  }

  let respawnedCount = 0;
  for (const room of Object.values(ctx.bundle.rooms)) {
    if (room.items.length === 0) {
      continue;
    }
    const area = Object.hasOwn(ctx.bundle.areas, room.area)
      ? ctx.bundle.areas[room.area]
      : undefined;
    if (area?.isDungeon) {
      continue;
    }

    const expectedByItem = new Map<string, number>();
    for (const stack of room.items) {
      expectedByItem.set(
        stack.item,
        (expectedByItem.get(stack.item) ?? 0) + stack.count,
      );
    }

    const currentStacks = getRoomStacks(ctx.state, room.id) ?? [];
    const currentByItem = new Map<string, number>();
    for (const stack of currentStacks) {
      currentByItem.set(
        stack.item,
        (currentByItem.get(stack.item) ?? 0) + stack.count,
      );
    }

    for (const [itemId, expected] of expectedByItem) {
      const current = currentByItem.get(itemId) ?? 0;
      if (current < expected) {
        const missing = expected - current;
        ctx.emit({
          type: 'roomItemAdded',
          room: room.id,
          item: itemId,
          count: missing,
        });
        respawnedCount += missing;
      }
    }
  }

  return respawnedCount;
}
